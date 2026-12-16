// SPDX-License-Identifier: Apache-2.0

// Parting a user's open change sets, of which only some changes are ever to be published, into
// copies, since the change history can only be added to. Part of the data access layer.

import {
  changes,
  changeSets,
  type ChangeRecord,
  recordChanges,
} from "@fathom/db";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { type StoredChange, type Transaction } from "./changes.ts";
import { storedKind } from "./change-set-kinds.ts";
import { openChangeSets } from "./draft-makers.ts";
import { madeInOrder } from "./history-order.ts";
import { changeKey } from "./unpublished-uses.ts";
import { type Row } from "./private-versions.ts";

// A change as the history stores it, to record again: as a copy, or undone.
const asRecorded = (change: StoredChange): ChangeRecord => ({
  recordType: change.recordType,
  recordId: change.recordId,
  action: change.action,
  field: change.field,
  tier: change.tier,
  oldValue: change.oldValue,
  newValue: change.newValue,
  draft: change.draft,
  peopleDays: change.peopleDays,
  keepsDraft: change.keepsDraft,
  takesBackOwn: change.takesBackOwn,
});

// A change set to part, as its copies keep it.
export interface PartedSet {
  id: string;
  kind: string;
  roleId: string | null;
  undoes: string | null;
}

// Copies some of a user's change set's changes, private, at its time and role. Returns the copy.
export const copyPart = (
  transaction: Transaction,
  userId: string,
  set: PartedSet,
  part: readonly StoredChange[],
): Promise<string | null> =>
  recordChanges(
    transaction,
    { userId, roleId: set.roleId },
    part.map(asRecorded),
    storedKind(set.kind),
    true,
    sql`(SELECT made_at FROM fathom.change_sets WHERE id = ${set.id})`,
    set.undoes ?? undefined,
  );

// Copies, at its time and role, each of the user's open change sets that changed both a record gone
// and another: its changes to records gone, which the withdrawal closes, and the rest, published as
// they would have been. The history can't be changed to part the change set, which, open when the
// withdrawal is made, is then never published nor shown, so nobody else sees what went.
export async function partOpenSets(
  transaction: Transaction,
  userId: string,
  gone: readonly Row[],
): Promise<StoredChange[]> {
  const goneKeys = new Set(gone.map(changeKey));
  // Only the change sets that changed a record gone; there is always one, as only a maker with a
  // record gone is withdrawn.
  const touching = transaction
    .selectDistinct({ id: changes.changeSetId })
    .from(changes)
    .where(
      or(
        ...gone.map(({ recordType, recordId }) =>
          and(
            eq(changes.recordType, recordType),
            eq(changes.recordId, recordId),
          ),
        ),
      ),
    );
  const rows = await transaction
    .select({
      change: changes,
      kind: changeSets.kind,
      roleId: changeSets.madeAsRoleId,
      undoes: changeSets.undoes,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        openChangeSets(userId),
        inArray(changes.changeSetId, touching),
        // A change given up on publishing, and the change it takes back, are as if never made, so
        // neither is copied, which would make it count again under a new id.
        isNull(changes.takesBack),
        sql`NOT EXISTS (SELECT 1 FROM fathom.changes AS back WHERE back.takes_back = ${changes.id})`,
      ),
    )
    .orderBy(...madeInOrder);
  const sets = new Map<
    string,
    {
      set: (typeof rows)[number];
      withdrawn: StoredChange[];
      kept: StoredChange[];
    }
  >();
  const ofGone: StoredChange[] = [];
  for (const row of rows) {
    const held = sets.get(row.change.changeSetId) ?? {
      set: row,
      withdrawn: [],
      kept: [],
    };
    const key = changeKey(row.change);
    if (goneKeys.has(key)) {
      held.withdrawn.push(row.change);
      ofGone.push(row.change);
    } else {
      held.kept.push(row.change);
    }
    sets.set(row.change.changeSetId, held);
  }
  for (const [id, { set, withdrawn, kept }] of sets) {
    if (withdrawn.length === 0 || kept.length === 0) continue;
    for (const part of [withdrawn, kept]) {
      await copyPart(transaction, userId, { ...set, id }, part);
    }
  }
  return ofGone;
}
