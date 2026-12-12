// SPDX-License-Identifier: Apache-2.0

// Discarding a published draft at once, for every kind of record: the discard is submitted as soon
// as it is made, so the draft goes for everyone rather than waiting as the user's private change.
// Part of the data access layer.

import {
  changes,
  type Database,
  privateChanges,
  type Transactor,
} from "@fathom/db";
import {
  draftKey,
  draftsAskedOf,
  draftsRequestSchema,
  type RecordType,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { type ChangeSetId, type Transaction } from "./changes.ts";
import { discardRecordDraft } from "./record-decisions.ts";
import { publishUnpublished } from "./unpublished.ts";

// The keys of the user's private changes a change set made.
async function privateKeysOf(
  transaction: Transaction,
  userId: string,
  changeSetId: string,
): Promise<string[]> {
  const rows = await transaction
    .selectDistinct({
      recordType: privateChanges.recordType,
      recordId: privateChanges.recordId,
    })
    .from(changes)
    .innerJoin(
      privateChanges,
      and(
        eq(privateChanges.recordType, changes.recordType),
        eq(privateChanges.recordId, changes.recordId),
        eq(privateChanges.userId, userId),
      ),
    )
    .where(and(eq(changes.changeSetId, changeSetId), eq(changes.draft, true)));
  return rows.map(({ recordType, recordId }) => draftKey(recordType, recordId));
}

// Submits at once the user's private changes a change set made, with nothing else of theirs,
// keeping their own side wherever someone else changed a value since, as taking back a whole draft,
// or putting it back, decides.
export async function submittedAtOnce(
  transaction: Transaction,
  actor: Actor,
  changeSetId: string,
): Promise<void> {
  const keys = await privateKeysOf(transaction, actor.user.id, changeSetId);
  if (keys.length === 0) return;
  await publishUnpublished(
    transaction,
    actor,
    { drafts: draftsRequestSchema.parse(draftsAskedOf(keys)) },
    true,
  );
}

// Makes the discard given, then submits what it changed, all together or none, so a discard whose
// submitting is refused changes nothing. Returns the change set that made it.
export function discardAtOnce(
  database: Database,
  actor: Actor,
  discard: (transactor: Transactor) => Promise<ChangeSetId>,
): Promise<ChangeSetId> {
  return database.transaction(async (transaction) => {
    const changeSetId = await discard(transaction);
    if (changeSetId !== null) {
      await submittedAtOnce(transaction, actor, changeSetId);
    }
    return changeSetId;
  });
}

// Discards the draft of one of the plan's records at once.
export const discardRecordAtOnce = (
  database: Database,
  maker: Actor,
  type: RecordType,
  id: string,
): Promise<ChangeSetId> =>
  discardAtOnce(database, maker, (transactor) =>
    discardRecordDraft(transactor, maker, type, id),
  );
