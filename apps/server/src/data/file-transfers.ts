// SPDX-License-Identifier: Apache-2.0

// Uploading a file to a Files column, and opening a file a record shows: who may, by the same rules
// as typing in the column and reading the record's page, and the words each refusal takes. Part of
// the data access layer.

import { type Database, files, privatePages } from "@fathom/db";
import {
  checkedUpload,
  columnTableOf,
  type FileRef,
  fileShown,
  mayUploadTo,
  notTakenType,
  seesColumnOf,
  type Tier,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Actor, seesSensitivity, storedTier } from "../access.ts";
import { BadRequestError, ForbiddenError, NotFoundError } from "../errors.ts";
import { columnAsSeenBy, noField } from "./column-state.ts";
import { typeOf } from "./column-types.ts";
import { readFileBytes, startFile, storeFileBytes } from "./files.ts";
import { type PrivateView, recordPersonalView } from "./history.ts";
import { shownRecord, type ShownKind } from "./shown-records.ts";
import { readTimeZone } from "./today.ts";
import { readColumnsById } from "./values.ts";

export const noFile = "There is no such file";
export const fileDeleted = "This file has been deleted";

// A file as an upload names it: its name, still percent-encoded, its declared size, and its bytes,
// each missing where the request left it out.
export interface Upload {
  name: string | undefined;
  size: number | undefined;
  body: AsyncIterable<Uint8Array> | undefined;
}

export const rawBodyOnly = "Send the file as application/octet-stream";

export interface OpenedFile {
  file: FileRef;
  bytes: AsyncIterable<Buffer>;
}

export interface FileAccess {
  upload(actor: Actor, columnId: string, upload: Upload): Promise<FileRef>;
  open(
    actor: Actor,
    kind: ShownKind,
    recordId: string,
    columnId: string,
    fileId: string,
  ): Promise<OpenedFile>;
}

const isId = (value: string) => z.uuid().safeParse(value).success;

// The column a file is uploaded to, its name and class, as the uploader may see it. A column they
// don't see, including a private page's that isn't theirs, is refused as one that isn't there, so
// a refusal never tells of it.
async function uploadColumn(
  database: Database,
  actor: Actor,
  columnId: string,
): Promise<{ called: string }> {
  const uploader = { id: actor.user.id, permissions: actor.permissions };
  const noColumn = new NotFoundError(noField);
  if (!isId(columnId)) throw noColumn;
  const [live] = await readColumnsById(database, [columnId]);
  // Read for every column, so a private page's takes as long to refuse as one that isn't there.
  const seen = await columnAsSeenBy(database, actor.user.id, columnId);
  if (live?.pageId !== null && live?.pageId !== undefined) {
    const [page] = await database
      .select({ userId: privatePages.userId })
      .from(privatePages)
      .where(eq(privatePages.id, live.pageId));
    const column = { pageMaker: String(page?.userId), dataClass: live.tier };
    if (live.type !== "files" || !mayUploadTo(uploader, column)) {
      throw noColumn;
    }
    return { called: live.name };
  }
  if (seen === undefined || typeOf(seen).type !== "files") throw noColumn;
  const column = {
    table: columnTableOf(seen.tableName),
    dataClass: storedTier(seen.visibility),
  };
  if (!seesColumnOf(actor.permissions, { ...column, linkedTable: null })) {
    throw noColumn;
  }
  if (!mayUploadTo(uploader, column)) throw new ForbiddenError();
  return { called: String(seen.name) };
}

// A header's percent-encoded name, or none where it can't be decoded.
function decodedName(encoded: string | undefined): string | undefined {
  try {
    return encoded === undefined ? undefined : decodeURIComponent(encoded);
  } catch {
    return undefined;
  }
}

// A column's class, live or as the reader sees its draft.
async function columnClass(
  database: Database,
  actor: Actor,
  columnId: string,
): Promise<Tier> {
  const [live] = await readColumnsById(database, [columnId]);
  if (live !== undefined) return live.tier;
  const seen = await columnAsSeenBy(database, actor.user.id, columnId);
  return storedTier(seen?.visibility);
}

// Records that a reader opened a file from a Personal or Confidential column, as reading its page
// would: naming the person for a person's file, and nobody for a planned hire's or a private
// page's.
async function recordOpened(
  database: Database,
  actor: Actor,
  kind: ShownKind,
  recordId: string,
  dataClass: Tier,
): Promise<void> {
  if (dataClass === "general") return;
  const timeZone = await readTimeZone(database);
  const record = (action: PrivateView, subjectId: string | null = null) =>
    recordPersonalView(database, actor.user.id, timeZone, action, subjectId);
  if (kind === "person") return record("file-opened", recordId);
  if (kind === "hire") {
    return record(
      seesSensitivity(actor, "hiring-plan")
        ? "hiring-plan-viewed"
        : "personal-viewed",
    );
  }
  return record("personal-viewed");
}

export function createFileAccess(
  database: Database,
  storageBytes: number,
): FileAccess {
  return {
    async upload(actor, columnId, { name: encoded, size: sentSize, body }) {
      const { called } = await uploadColumn(database, actor, columnId);
      if (body === undefined) throw new BadRequestError(rawBodyOnly);
      const checked = checkedUpload(called, decodedName(encoded), sentSize);
      if ("refusal" in checked) throw new BadRequestError(checked.refusal);
      const { name, type, size } = checked;
      const id = await startFile(
        database,
        { fieldId: columnId, name, type, size, uploadedBy: actor.user.id },
        storageBytes,
      );
      const problem = await storeFileBytes(database, id, { type, size }, body);
      if (problem === "not-its-type") {
        throw new BadRequestError(notTakenType(called, name));
      }
      if (problem !== undefined) {
        throw new BadRequestError(
          `${name} didn't arrive whole. Add it to ${called} again`,
        );
      }
      return { id, name, type, size };
    },

    async open(actor, kind, recordId, columnId, fileId) {
      const row = [recordId, columnId, fileId].every(isId)
        ? await shownRecord(database, actor, kind, recordId)
        : undefined;
      const file =
        row === undefined ? undefined : fileShown(row, columnId, fileId);
      if (file === undefined) throw new NotFoundError(noFile);
      const [stored] = await database
        .select({ complete: files.complete, deletedAt: files.deletedAt })
        .from(files)
        .where(eq(files.id, fileId));
      if (stored?.complete !== true || stored.deletedAt !== null) {
        throw new NotFoundError(fileDeleted);
      }
      await recordOpened(
        database,
        actor,
        kind,
        recordId,
        await columnClass(database, actor, columnId),
      );
      return { file, bytes: readFileBytes(database, fileId) };
    },
  };
}
