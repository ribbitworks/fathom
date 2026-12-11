// SPDX-License-Identifier: Apache-2.0

// Rejecting drafts: each goes back to its makers as their own private changes, for the approver's
// reason, and nobody else sees it any more. Part of the data access layer.

import { changes, changeSets, privateChanges } from "@fathom/db";
import type { DraftKind, Tier } from "@fathom/shared";
import { and, desc, eq } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import {
  changesBetween,
  recordChangesAs,
  type Transaction,
} from "./changes.ts";
import { draftMakers, everything, type Maker } from "./draft-makers.ts";
import { asDraft, type Draft, type Recorded } from "./draft-records.ts";
import {
  deleteDrafts,
  keepUnpublished,
  readDrafts,
  setRejection,
} from "./drafts.ts";

// Whom a rejected draft goes back to, with the fields each gets: each maker the fields they last
// changed, and whoever changed it last any field nobody is named for, such as one Fathom set. An
// addition goes whole to whoever added it, and a removal to whoever removed it, the draft's last
// change. None where no account made it.
export function givenBackTo(
  draft: Pick<Draft, "action" | "fields">,
  maker:
    Pick<Maker, "fieldEditorIds" | "editorIds" | "firstEditorId"> | undefined,
): Map<string, Recorded> {
  const last = maker?.editorIds
    .filter((editor): editor is string => editor !== null)
    .at(-1);
  if (maker === undefined || last === undefined) return new Map();
  if (draft.action === "created") {
    return new Map([[maker.firstEditorId ?? last, draft.fields]]);
  }
  if (draft.action === "deleted") return new Map([[last, draft.fields]]);
  const given = new Map<string, Recorded>();
  for (const [field, value] of Object.entries(draft.fields)) {
    const owner = maker.fieldEditorIds.get(field) ?? last;
    given.set(owner, { ...given.get(owner), [field]: value });
  }
  return given;
}

// A maker's own private change once a rejection gives them fields back: their later private change
// to a field stands over what comes back, and one of another action, or that holds its whole draft,
// stands as it is.
export function withGivenBack(
  action: Draft["action"],
  fields: Recorded,
  kept: typeof privateChanges.$inferSelect | undefined,
): Pick<Draft, "action" | "fields"> {
  if (kept === undefined) return { action, fields };
  const own = Object.keys(kept.startedFrom);
  if (kept.action !== action || action !== "changed" || own.length === 0) {
    return { action: kept.action as Draft["action"], fields: kept.fields };
  }
  return {
    action,
    fields: {
      ...fields,
      ...Object.fromEntries(
        Object.entries(kept.fields).filter(([field]) => own.includes(field)),
      ),
    },
  };
}

// How a maker last changed a record's draft: the role they acted as, and the tier of each field.
async function lastMade(
  transaction: Transaction,
  recordType: DraftKind,
  id: string,
  userId: string,
): Promise<{ roleId: string | null; tierOf: (field: string) => Tier }> {
  const rows = await transaction
    .select({
      field: changes.field,
      tier: changes.tier,
      roleId: changeSets.madeAsRoleId,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        eq(changes.recordType, recordType),
        eq(changes.recordId, id),
        eq(changes.draft, true),
        eq(changeSets.madeBy, userId),
      ),
    )
    .orderBy(desc(changeSets.madeAt), desc(changes.id));
  const tiers = new Map<string, Tier>();
  for (const { field, tier } of rows) {
    if (!tiers.has(field)) tiers.set(field, storedTier(tier));
  }
  return {
    roleId: rows[0]?.roleId ?? null,
    tierOf: (field) => tiers.get(field) ?? "general",
  };
}

// The changes a maker's private change set records for what a rejection gives back: each field
// from its live value, or the whole record added or removed.
function givenBackChanges(
  recordType: DraftKind,
  id: string,
  draft: Pick<Draft, "action" | "fields">,
  live: Recorded | undefined,
  tierOf: (field: string) => Tier,
) {
  const fields = Object.keys(draft.fields);
  if (draft.action === "created") {
    return changesBetween(
      recordType,
      id,
      "created",
      undefined,
      draft.fields,
      fields,
      tierOf,
    );
  }
  if (draft.action === "deleted") {
    return changesBetween(
      recordType,
      id,
      "deleted",
      live,
      undefined,
      Object.keys(live ?? {}),
      tierOf,
    );
  }
  return changesBetween(
    recordType,
    id,
    "changed",
    live,
    { ...live, ...draft.fields },
    fields,
    tierOf,
  );
}

// Rejects the published drafts of the records of one kind given for a reason: each goes back to its
// makers as their own private changes, rejected for it, and the published draft goes. A draft no
// account made stays published, rejected, as one could be before.
export async function rejectedIn(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  reason: string,
  liveOf: (id: string) => Recorded | undefined,
): Promise<void> {
  const published = await readDrafts(transaction, recordType, ids);
  // The published draft's makers only: the approver's own private changes are not part of it.
  const makers = await draftMakers(
    transaction,
    recordType,
    ids,
    everything,
    actor,
    new Set(),
  );
  const kept: string[] = [];
  for (const id of ids) {
    const draft = published.get(id);
    const given =
      draft === undefined
        ? new Map<string, Recorded>()
        : givenBackTo(draft, makers.get(id));
    if (draft === undefined || given.size === 0) {
      kept.push(id);
      continue;
    }
    await deleteDrafts(transaction, recordType, [id]);
    for (const [userId, fields] of given) {
      const own = and(
        eq(privateChanges.recordType, recordType),
        eq(privateChanges.recordId, id),
        eq(privateChanges.userId, userId),
      );
      const [before] = await transaction
        .select()
        .from(privateChanges)
        .where(own);
      const live = liveOf(id);
      await keepUnpublished(
        transaction,
        userId,
        recordType,
        id,
        withGivenBack(draft.action, fields, before),
        live,
      );
      // Saved as the maker's own private change set, as their changes to a draft always are.
      const { roleId, tierOf } = await lastMade(
        transaction,
        recordType,
        id,
        userId,
      );
      await recordChangesAs(
        transaction,
        { userId, roleId },
        asDraft(
          givenBackChanges(
            recordType,
            id,
            { action: draft.action, fields },
            live,
            tierOf,
          ),
        ),
        "edit",
        true,
      );
      // What comes back was the maker's own, so it starts from the live record, not from the
      // published draft that is gone; a change kept whole starts from nothing, as before.
      const [after] = await transaction
        .select({ startedFrom: privateChanges.startedFrom })
        .from(privateChanges)
        .where(own);
      const rebased =
        after === undefined || Object.keys(after.startedFrom).length === 0
          ? after?.startedFrom
          : {
              ...after.startedFrom,
              ...Object.fromEntries(
                Object.keys(fields).map((field) => [
                  field,
                  // The fields are the draft's own, just given back.
                  // eslint-disable-next-line security/detect-object-injection
                  live?.[field] ?? null,
                ]),
              ),
            };
      await transaction
        .update(privateChanges)
        .set({
          reason,
          ...(rebased === undefined ? {} : { startedFrom: rebased }),
        })
        .where(own);
    }
  }
  await setRejection(transaction, recordType, kept, {
    state: "rejected",
    reason,
  });
}
