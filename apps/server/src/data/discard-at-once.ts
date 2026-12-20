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
import { findingGiveBack } from "./discard-give-back.ts";
import { lockDrafts } from "./drafts.ts";
import { featureTeamTier } from "./feature-team-sight.ts";
import { takesSubmitted, takingBackOwn } from "./own-taken-back.ts";
import { MisfitError } from "./misfit-error.ts";
import { discardRecordDraft } from "./record-decisions.ts";
import {
  keepPartsGiven,
  othersPartsOf,
  partsGoing,
} from "./rejected-drafts.ts";
import { publishUnpublished, stillPrivateIn } from "./unpublished.ts";
import { changeKey } from "./unpublished-uses.ts";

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
// another of the user's roles, since the change set would then wait where nobody sees it, and where
// another account's waiting draft holds any, such as taking a fill out of that draft, since the rest
// would then take effect without it. The drafts it takes away hold nothing.
export async function submittedAtOnce(
  transaction: Transaction,
  actor: Actor,
  changeSetId: ChangeSetId,
  discarded: ReadonlySet<string> = new Set(),
): Promise<void> {
  if (changeSetId === null) return;
  const keys = keysOf(
    await stillPrivateIn(transaction, actor.user.id, changeSetId),
  );
  if (keys.length === 0) return;
  const { left, waiting = 0 } = await publishUnpublished(
    transaction,
    actor,
    { drafts: askedOf(keys) },
    "mine",
    { changed: new Set(keys), discarded },
  );
  if (left > 0) {
    throw new ConflictError(
      "Part of this was made as another role, so it can't take effect at once.",
    );
  }
  if (waiting > 0) {
    throw new ConflictError(
      "Another draft this would change is waiting. It must be approved, rejected or discarded first.",
    );
  }
}

// A refusal of submitting what a discard changed, in the words of the discard the user asked for.
function inDiscardWords(error: unknown): unknown {
  if (!(error instanceof MisfitError)) return error;
  const { reason } = error;
  return new ConflictError(
    `The draft can't be discarded, as ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
  );
}

// Makes the discard given, then submits what it changed, all together or none, so a discard whose
// submitting is refused changes nothing, and gives each other maker of the draft their part back.
// Returns the change set that made it.
export function discardAtOnce(
  database: Database,
  actor: Actor,
  discard: (transactor: Transactor) => Promise<ChangeSetId>,
): Promise<ChangeSetId> {
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const givingBack: ((submitted: Transaction) => Promise<void>)[] = [];
    const discarded = new Set<string>();
    const changeSetId = await findingGiveBack(
      async (
        reader,
        discarder,
        recordType,
        ids,
        liveOf,
        { untold, withheld },
      ) => {
        for (const recordId of ids) {
          discarded.add(changeKey({ recordType, recordId }));
        }
        const { parts, seenBy, draftNow } = await partsGoing(
          reader,
          discarder,
          recordType,
          ids,
          liveOf,
          othersPartsOf(discarder.user.id, {
            evenWithNoPart: untold !== undefined,
          }),
          untold,
          withheld,
        );
        const going = parts.filter(
          await seenBy(parts, untold === undefined ? "draft" : "part"),
        );
        if (going.length === 0) return;
        // Given once the discard is submitted, so what others get back is theirs from after it.
        givingBack.push((submitted) =>
          keepPartsGiven(
            submitted,
            recordType,
            going,
            draftNow,
            liveOf,
            () => null,
          ),
        );
      },
      () =>
        takingBackOwn(
          transaction,
          actor.user.id,
          () => discard(transaction),
          featureTeamTier(actor.dataClasses),
        ),
    );
    // A discard of changes nobody else saw stays as private as they were.
    if (
      changeSetId === null ||
      !(await takesSubmitted(transaction, actor.user.id, changeSetId))
    ) {
      return changeSetId;
    }
    try {
      await submittedAtOnce(transaction, actor, changeSetId, discarded);
    } catch (error) {
      throw inDiscardWords(error);
    }
    for (const give of givingBack) await give(transaction);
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
