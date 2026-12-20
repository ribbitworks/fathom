// SPDX-License-Identifier: Apache-2.0

// Discarding a user's private changes, all at once or those chosen, recording what takes each
// record back. Part of the data access layer.

import { type Database } from "@fathom/db";
import {
  type DraftKind,
  draftKey,
  draftsAskedOf,
  type DraftsRequest,
  draftsRequestSchema,
} from "@fathom/shared";
import { type Actor } from "../access.ts";
import { draftKeys, draftMakers, everything } from "./draft-makers.ts";
import { madeByOthersOnly } from "./draft-standing.ts";
import { NotFoundError } from "../errors.ts";
import { type ChangeSetId } from "./changes.ts";
import { lockDrafts } from "./drafts.ts";
import { changeKey } from "./unpublished-uses.ts";
import { refuseLoopsBroughtBack } from "./column-checks.ts";
import { idsOf, readGoing, requireDrafting } from "./private-versions.ts";
import { givingUpDiscards } from "./private-give-ups.ts";
import { withdraw } from "./private-withdrawals.ts";

// Discards the actor's unpublished drafts a request chooses, with those that use them, or every one
// when it chooses none, recording the changes that takes back, and returns how many records'
// changes it discarded. Discarding them all ends every change set they were saved in, so none is
// ever published. Discarding some is recorded as discarding each record's draft is: a discard where
// no published draft is left, which no longer credits who changed it, and an edit back to the
// published draft otherwise. Neither is published, as nothing of it is left to submit.
export async function discardUnpublished(
  database: Database,
  actor: Actor,
  chosen?: DraftsRequest,
): Promise<number> {
  requireDrafting(actor);
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const userId = actor.user.id;
    const { versions, rows } = await readGoing(
      transaction,
      userId,
      chosen,
      "discard",
    );
    if (rows.length === 0) return 0;
    const maker = { userId, roleId: actor.roleId };
    if (chosen === undefined) {
      await withdraw(
        transaction,
        maker,
        versions,
        [{ kind: "withdrawal", rows }],
        actor.dataClasses,
      );
      await refuseLoopsBroughtBack(transaction, actor, idsOf(rows, "field"));
      return rows.length;
    }
    const published = await draftKeys(transaction, rows);
    await givingUpDiscards(transaction, actor, rows);
    await withdraw(
      transaction,
      maker,
      versions,
      [
        {
          kind: "discard",
          rows: rows.filter((row) => !published.has(changeKey(row))),
        },
        {
          kind: "edit",
          rows: rows.filter((row) => published.has(changeKey(row))),
        },
      ],
      actor.dataClasses,
    );
    await refuseLoopsBroughtBack(transaction, actor, idsOf(rows, "field"));
    return rows.length;
  });
}

// Whether the actor's private change stands over a published draft of the record that only others
// made, which discarding their change leaves for its makers.
async function overOthersOnly(
  database: Database,
  actor: Actor,
  { kind, id }: { kind: DraftKind; id: string },
): Promise<boolean> {
  const maker = (
    await draftMakers(database, kind, [id], everything, actor)
  ).get(id);
  return maker?.published !== undefined && madeByOthersOnly(maker);
}

// Discards a record's draft as the discard given does. The actor's own private change goes alone
// where only others made the published draft beneath, which stays for them, unless the kind takes
// the whole draft for that actor, and where the discard finds no draft, as for a private change
// taking back the published draft, which rules see as none. Either is discarded as on the Drafts
// page, with nothing to undo. A private change submitted meanwhile, making the actor one of the
// draft's makers, leaves nothing private to discard, so the whole draft's discard decides.
export async function discardWithTakingBack(
  database: Database,
  actor: Actor,
  draft: { kind: DraftKind; id: string },
  discard: () => Promise<ChangeSetId>,
  { takesWhole }: { takesWhole?: () => Promise<boolean> } = {},
): Promise<ChangeSetId> {
  const asked = () =>
    draftsRequestSchema.parse(draftsAskedOf([draftKey(draft.kind, draft.id)]));
  if (
    (await overOthersOnly(database, actor, draft)) &&
    !(await takesWhole?.()) &&
    (await discardUnpublished(database, actor, asked())) > 0
  ) {
    return null;
  }
  try {
    return await discard();
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    try {
      await discardUnpublished(database, actor, asked());
    } catch {
      // The actor has no private change of the record to discard, or may make none, so the record
      // has no draft of theirs at all.
      throw error;
    }
    return null;
  }
}
