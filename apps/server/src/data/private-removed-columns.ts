// SPDX-License-Identifier: Apache-2.0

// Giving up, on publishing, the values of private changes in added columns removed since, which no
// draft could be approved with. Part of the data access layer.

import { fieldOfValue, fields, inChunks } from "@fathom/db";
import { type BlindField, type DraftKind } from "@fathom/shared";
import { inArray } from "drizzle-orm";
import { type Actor } from "../access.ts";
import { type Transaction } from "./changes.ts";
import { toUnpublished, wantsNoDraft } from "./draft-records.ts";
import { draftsForRules, sameDraft } from "./drafts.ts";
import { givenUp, type Seen, seenByOthers } from "./private-conflicts.ts";
import { giveUp } from "./private-give-ups.ts";
import { type Resolved } from "./private-resolutions.ts";
import {
  ownRows,
  readVersions,
  type Row,
  subjectOf,
  type Versions,
} from "./private-versions.ts";
import { togetherIn, wholeChoices } from "./together.ts";
import { changeKey } from "./unpublished-uses.ts";
import { valueFieldsIn } from "./values.ts";

// Those of the columns given that are neither live nor in a draft the user sees.
async function removedAmong(
  transaction: Transaction,
  userId: string,
  columnIds: readonly string[],
): Promise<Set<string>> {
  const removed = new Set(columnIds);
  for (const chunk of inChunks([...removed])) {
    const live = await transaction
      .select({ id: fields.id })
      .from(fields)
      .where(inArray(fields.id, chunk));
    for (const { id } of live) removed.delete(id);
  }
  if (removed.size === 0) return removed;
  const drafted = await draftsForRules(
    transaction,
    "field",
    [...removed],
    userId,
  );
  for (const id of drafted.keys()) removed.delete(id);
  return removed;
}

// A private change without its values in the columns removed, where it has any: nothing once it is
// left changing nothing over what others see. Only a value it holds counts, so a removal, or a value
// put back as it was, is as it was.
export function withoutValuesIn(
  removed: ReadonlySet<string>,
  row: Row,
  seen: Seen,
): Resolved | undefined {
  const left = new Set(
    valueFieldsIn(row.fields).filter((field) =>
      removed.has(String(fieldOfValue(field))),
    ),
  );
  if (left.size === 0) return undefined;
  const rest = givenUp(
    row,
    seen,
    wholeChoices(togetherIn(row.recordType), left),
  );
  const changesNothing =
    rest === undefined ||
    sameDraft(
      wantsNoDraft(rest) ? undefined : toUnpublished(rest),
      seen.published,
    );
  return {
    row,
    publishing: changesNothing ? undefined : rest,
    givenUp: left,
    whole: false,
    columnsRemoved: true,
  };
}

// The private changes going without their values in columns removed since, which are given up, with
// the versions they then make and what was given up.
export async function withoutRemovedColumns(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  rows: Row[],
): Promise<{ versions: Versions; rows: Row[]; givenUp: BlindField[] }> {
  const userId = actor.user.id;
  const removed = await removedAmong(
    transaction,
    userId,
    rows
      .flatMap((row) => valueFieldsIn(row.fields))
      .map((field) => String(fieldOfValue(field))),
  );
  const leaving = rows.flatMap(
    (row) => withoutValuesIn(removed, row, seenByOthers(versions, row)) ?? [],
  );
  if (leaving.length === 0) return { versions, rows, givenUp: [] };
  const named = leaving.flatMap(({ row, givenUp: left }) =>
    [...left].map((field): BlindField => ({
      // Only kinds with drafts have values in added columns.
      recordType: row.recordType as DraftKind,
      recordId: row.recordId,
      subject: subjectOf(versions, row, actor),
      field,
      columnRemoved: true,
    })),
  );
  await giveUp(transaction, actor, versions, leaving);
  const going = new Set(rows.map(changeKey));
  const all = await ownRows(transaction, userId);
  return {
    versions: await readVersions(transaction, userId, all),
    rows: all.filter((row) => going.has(changeKey(row))),
    givenUp: named,
  };
}
