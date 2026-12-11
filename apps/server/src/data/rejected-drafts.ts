// SPDX-License-Identifier: Apache-2.0

// Rejecting drafts: each goes back to its makers as their own private changes, for the approver's
// reason, and nobody else sees it any more. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import type { DraftKind } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { draftMakers, everything, type Maker } from "./draft-makers.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import {
  deleteDrafts,
  keepUnpublished,
  readDrafts,
  setRejection,
} from "./drafts.ts";

// Whom a rejected draft goes back to, with the fields each gets: each maker the fields they last
// changed, and whoever changed it last any field nobody is named for, such as one Fathom set. An
// addition or a removal goes whole to whoever changed it first. None where no account made it.
export function givenBackTo(
  draft: Pick<Draft, "action" | "fields">,
  maker: Pick<Maker, "fieldEditorIds" | "editorIds"> | undefined,
): Map<string, Recorded> {
  const accounts = (maker?.editorIds ?? []).filter(
    (editor): editor is string => editor !== null,
  );
  const last = accounts.at(-1);
  const [first] = accounts;
  if (first === undefined || last === undefined) return new Map();
  if (draft.action !== "changed") return new Map([[first, draft.fields]]);
  const given = new Map<string, Recorded>();
  for (const [field, value] of Object.entries(draft.fields)) {
    const owner = maker?.fieldEditorIds.get(field) ?? last;
    given.set(owner, { ...given.get(owner), [field]: value });
  }
  return given;
}

// A maker's own private change once a rejection gives them fields back: their later private change
// to a field stands over what comes back, and one of another action, or that holds its whole draft,
// stands as it is.
function withGivenBack(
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
  const makers = await draftMakers(
    transaction,
    recordType,
    ids,
    everything,
    actor,
  );
  const kept: string[] = [];
  for (const id of ids) {
    const draft = published.get(id);
    const given =
      draft === undefined ? new Map() : givenBackTo(draft, makers.get(id));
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
      await keepUnpublished(
        transaction,
        userId,
        recordType,
        id,
        withGivenBack(draft.action, fields, before),
        liveOf(id),
      );
      await transaction.update(privateChanges).set({ reason }).where(own);
    }
  }
  await setRejection(transaction, recordType, kept, {
    state: "rejected",
    reason,
  });
}
