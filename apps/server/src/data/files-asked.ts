// SPDX-License-Identifier: Apache-2.0

// The files a save names, checked so nobody can name a file they may not: each must be in the cell
// already, or the editor's own complete upload to that column. Part of the data access layer.

import { files, type Reader, valueField } from "@fathom/db";
import { fileLimits, type FileRef, fileRefSchema } from "@fathom/shared";
import { and, inArray, isNull } from "drizzle-orm";
import { BadRequestError, ConflictError } from "../errors.ts";
import type { Recorded } from "./draft-records.ts";
import { fileIdsOf, filesOf } from "./column-types.ts";
import { fileOrder } from "./files.ts";
import { type LinksBefore, publishedDraft } from "./linked-records.ts";
import type { ColumnInfo } from "./values.ts";

// The files a version names, in any column.
const filesIn = (version: Recorded | undefined): string[] =>
  Object.values(version ?? {}).flatMap(fileIdsOf);

// The files wanted that none of those held names.
const newlyNamed = (wanted: readonly string[], held: readonly string[]) =>
  wanted.filter((id) => !held.includes(id));

// The files among those given that are still there and not given up, each locked until the save
// ends, so clean-up can't give it up meanwhile.
async function filesThere(
  reader: Reader,
  ids: readonly string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await reader
    .select({ id: files.id })
    .from(files)
    .where(and(inArray(files.id, [...ids]), isNull(files.deletedAt)))
    .for("key share");
  return new Set(rows.map(({ id }) => id));
}

// A version Undo would put back, and the versions its record holds now.
export interface UndoneFiles {
  wanted: Recorded | undefined;
  now: readonly (Recorded | undefined)[];
}

export const fileGone = "A file this would put back has been deleted";

// Refuses Undo putting back versions that newly name a file given up since, each beside the versions
// its record holds now. A file a version now holds stays, so a deleted file never blocks the files
// beside it.
export async function keepFiles(
  reader: Reader,
  undone: readonly UndoneFiles[],
): Promise<void> {
  const newly = undone.flatMap(({ wanted, now }) =>
    newlyNamed(filesIn(wanted), now.flatMap(filesIn)),
  );
  const there = await filesThere(reader, newly);
  if (newly.some((id) => !there.has(id))) throw new ConflictError(fileGone);
}

// Changes with the files they would newly put back that are given up since left out, as
// `withoutGoneLinks` leaves out links, so one missing file can't stop a whole page coming back.
export async function withoutGoneFiles<
  Row extends { oldValue: unknown; newValue: unknown },
>(reader: Reader, rows: readonly Row[]): Promise<Row[]> {
  const newly = (row: Row) =>
    newlyNamed(fileIdsOf(row.oldValue), fileIdsOf(row.newValue));
  const there = await filesThere(reader, rows.flatMap(newly));
  return rows.map((row) => {
    const old = filesOf(row.oldValue);
    if (old === undefined) return row;
    const gone = new Set(newly(row).filter((id) => !there.has(id)));
    const kept = old.filter(({ id }) => !gone.has(id));
    return { ...row, oldValue: kept.length === 0 ? null : { files: kept } };
  });
}

const noFile = (column: ColumnInfo) =>
  `${column.name} names a file that no longer exists`;

// Each column's files as asked for, by column, with their details, in the order they're read back,
// or null for none. A file may be named if the cell already holds it, in the version the save
// changes, the record's published draft or its live value, or if the editor uploaded it to that
// column, it arrived whole, and it isn't given up. Each file named is locked until the save ends, so
// clean-up can't give it up meanwhile.
export async function filesAsked(
  reader: Reader,
  editorId: string,
  columns: readonly ColumnInfo[],
  asked: Readonly<Record<string, readonly string[] | null>>,
  { current, record }: Pick<LinksBefore, "current" | "record">,
): Promise<Record<string, FileRef[] | null>> {
  const ids = Object.values(asked).flatMap((each) => each ?? []);
  // Read only for a save naming files, so others make no more queries.
  const namesAny = ids.length > 0;
  const versions = [
    current,
    record?.live,
    namesAny && record !== undefined
      ? await publishedDraft(reader, record)
      : undefined,
  ];
  const rows = namesAny
    ? await reader
        .select()
        .from(files)
        .where(inArray(files.id, ids))
        .orderBy(...fileOrder)
        .for("key share")
    : [];
  return Object.fromEntries(
    Object.entries(asked).map(([columnId, wanted]) => {
      const column = columns.find(({ id }) => id === columnId);
      // A column of another type is refused as its checker finds it.
      if (column?.type !== "files" || wanted === null || wanted.length === 0) {
        return [columnId, null];
      }
      if (wanted.length > fileLimits.perCell) {
        throw new BadRequestError(
          `${column.name} takes up to ${String(fileLimits.perCell)} files`,
        );
      }
      const held = new Map(
        versions.flatMap((version) =>
          (filesOf(version?.[valueField(columnId)]) ?? []).map(
            (file): [string, FileRef] => [file.id, file],
          ),
        ),
      );
      const asked = rows.filter((row) => wanted.includes(row.id));
      const named = asked.map((row): FileRef => {
        const inCell = held.get(row.id);
        if (inCell !== undefined) return inCell;
        const mayName =
          row.fieldId === columnId &&
          row.uploadedBy === editorId &&
          row.complete &&
          row.deletedAt === null;
        if (!mayName) throw new BadRequestError(noFile(column));
        const { id, name, type, size } = row;
        return fileRefSchema.parse({ id, name, type, size });
      });
      if (named.length !== wanted.length) {
        throw new BadRequestError(noFile(column));
      }
      return [columnId, named];
    }),
  );
}
