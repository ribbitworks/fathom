// SPDX-License-Identifier: Apache-2.0

// Discarding a published draft at once, for every kind of record. Part of the data access layer.

import { type Database, privateChanges, type Transactor } from "@fathom/db";
import {
  type DraftKind,
  draftKey,
  draftsAskedOf,
  draftsRequestSchema,
  type RecordType,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { type ChangeSetId, type Transaction } from "./changes.ts";
import { draftKeys } from "./draft-makers.ts";
import { lockDrafts } from "./drafts.ts";
import { discardUnpublished } from "./private-discards.ts";
import { discardRecordDraft } from "./record-decisions.ts";
import { publishUnpublished, stillPrivateIn } from "./unpublished.ts";

// The record whose draft a discard is asked for.
export interface DiscardAsked {
  kind: DraftKind;
  id: string;
}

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
// keeping their own side wherever someone else changed a value since. Refused where any would stay
// private, held by another account's waiting draft or left for another of the user's roles, since
// the change set would then wait where nobody sees it.
export async function submittedAtOnce(
  transaction: Transaction,
  actor: Actor,
  changeSetId: string,
): Promise<void> {
  const keys = keysOf(
    await stillPrivateIn(transaction, actor.user.id, changeSetId),
  );
  if (keys.length === 0) return;
  const { left, waiting = 0 } = await publishUnpublished(
    transaction,
    actor,
    { drafts: askedOf(keys) },
    "mine",
  );
  if (left > 0 || waiting > 0) {
    throw new ConflictError(
      "Part of this is held by another draft, or was made as another role, so it can't take effect at once",
    );
  }
}

const submitAgain = /; [^;]*, then submit again$/;

// A refusal of submitting what a discard changed, in the words of the discard the user asked for.
function inDiscardWords(error: unknown): unknown {
  if (!(error instanceof ConflictError) || !submitAgain.test(error.message)) {
    return error;
  }
  const reason = error.message.replace(submitAgain, "");
  return new ConflictError(
    `The draft can't be discarded, as ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
  );
}

// Makes the discard given, then submits what it changed, all together or none. Where the user has
// their own private change over the published draft asked about, only that private change goes, as
// its menu says. Refused where the discard changes another record the user has private changes to,
// since submitting it would submit those too.
export function discardAtOnce(
  database: Database,
  actor: Actor,
  asked: DiscardAsked,
  discard: (transactor: Transactor) => Promise<ChangeSetId>,
): Promise<ChangeSetId> {
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const key = draftKey(asked.kind, asked.id);
    const privateBefore = new Set(
      keysOf(
        await transaction
          .select({
            recordType: privateChanges.recordType,
            recordId: privateChanges.recordId,
          })
          .from(privateChanges)
          .where(eq(privateChanges.userId, actor.user.id)),
      ),
    );
    const published = await draftKeys(transaction, [
      { recordType: asked.kind, recordId: asked.id },
    ]);
    if (privateBefore.has(key) && published.has(key)) {
      await discardUnpublished(transaction, actor, askedOf([key]));
      return null;
    }
    const changeSetId = await discard(transaction);
    if (changeSetId === null) return null;
    const touched = keysOf(
      await stillPrivateIn(transaction, actor.user.id, changeSetId),
    );
    if (touched.some((one) => one !== key && privateBefore.has(one))) {
      throw new ConflictError(
        "This discard changes records you have private changes to; submit or discard those first",
      );
    }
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
  discardAtOnce(database, maker, { kind: type, id }, (transactor) =>
    discardRecordDraft(transactor, maker, type, id),
  );
