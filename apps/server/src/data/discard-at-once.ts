// SPDX-License-Identifier: Apache-2.0

// Discarding a published draft at once, for every kind of record. Part of the data access layer.

import { type Database, type Transactor } from "@fathom/db";
import {
  draftKey,
  draftsAskedOf,
  draftsRequestSchema,
  type RecordType,
} from "@fathom/shared";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { type ChangeSetId, type Transaction } from "./changes.ts";
import { lockDrafts } from "./drafts.ts";
import { takingBackOwn } from "./own-taken-back.ts";
import { discardRecordDraft } from "./record-decisions.ts";
import { publishUnpublished, stillPrivateIn } from "./unpublished.ts";

const keysOf = (
  rows: readonly { recordType: string; recordId: string }[],
): string[] => [
  ...new Set(
    rows.map(({ recordType, recordId }) => draftKey(recordType, recordId)),
  ),
];

const askedOf = (keys: readonly string[]) =>
  draftsRequestSchema.parse(draftsAskedOf(keys));

// Submits at once the user's private changes a change set made, with nothing else of theirs,
// keeping their own side wherever someone else changed a value since. Refused where any is left for
// another of the user's roles, since the change set would then wait where nobody sees it. A change
// another account's waiting draft holds, such as taking a fill out of that draft, stays private
// until that draft is decided, as Submit leaves it.
export async function submittedAtOnce(
  transaction: Transaction,
  actor: Actor,
  changeSetId: ChangeSetId,
): Promise<void> {
  if (changeSetId === null) return;
  const keys = keysOf(
    await stillPrivateIn(transaction, actor.user.id, changeSetId),
  );
  if (keys.length === 0) return;
  const { left } = await publishUnpublished(
    transaction,
    actor,
    { drafts: askedOf(keys) },
    "mine",
  );
  if (left > 0) {
    throw new ConflictError(
      "Part of this was made as another role, so it can't take effect at once",
    );
  }
}

const submitAgain = /\. [^.]*, then submit again\.$/;

// A refusal of submitting what a discard changed, in the words of the discard the user asked for.
function inDiscardWords(error: unknown): unknown {
  if (!(error instanceof ConflictError) || !submitAgain.test(error.message)) {
    return error;
  }
  const reason = error.message.replace(submitAgain, "");
  return new ConflictError(
    `The draft can't be discarded, as ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.`,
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
    await lockDrafts(transaction);
    const changeSetId = await takingBackOwn(transaction, actor.user.id, () =>
      discard(transaction),
    );
    try {
      await submittedAtOnce(transaction, actor, changeSetId);
    } catch (error) {
      throw inDiscardWords(error);
    }
    return changeSetId;
  });
}

export const discardRecordAtOnce = (
  database: Database,
  maker: Actor,
  type: RecordType,
  id: string,
): Promise<ChangeSetId> =>
  discardAtOnce(database, maker, (transactor) =>
    discardRecordDraft(transactor, maker, type, id),
  );
