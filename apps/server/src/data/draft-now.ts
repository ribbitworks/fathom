// SPDX-License-Identifier: Apache-2.0

// What each record's published draft holds now, by the change history: the changes a rejection
// judges its makers' sight by. Part of the data access layer.

import { changes, changeSets, inChunks } from "@fathom/db";
import { type DraftKind, mostSensitive, type Tier } from "@fathom/shared";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { storedTier } from "../access.ts";
import type { StoredChange, Transaction } from "./changes.ts";
import {
  changesShared,
  madeInOrder,
  notGivenUp,
  placeMade,
} from "./history-order.ts";
import { draftAsRejected } from "./history-visibility.ts";

export interface DraftNow {
  // The published changes to each record's draft since each field was last changed live, oldest
  // first, as a rejection's reason is judged by.
  changesOf: (id: string) => StoredChange[];
  // The tier each field of a record's draft was last recorded at; a field the history never named,
  // such as one Fathom set, as the most sensitive the draft holds, rather than trusted as General.
  tierOf: (id: string) => (field: string) => Tier;
  // The role a user last changed a record's draft as, or null for none recorded, as the seed's.
  roleOf: (id: string, userId: string) => string | null;
}

export async function readDraftNow(
  transaction: Transaction,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<DraftNow> {
  const live = alias(changes, "live");
  const liveSet = alias(changeSets, "live_set");
  const found = new Map<string, StoredChange[]>();
  const roles = new Map<string, string | null>();
  for (const chunk of inChunks([...ids])) {
    // Each field's last live change, found once rather than looked for again for every draft change.
    const lastLive = transaction
      .selectDistinctOn([live.recordId, live.field], {
        recordId: live.recordId,
        field: live.field,
        madeAt: liveSet.madeAt,
        id: live.id,
      })
      .from(live)
      .innerJoin(liveSet, eq(liveSet.id, live.changeSetId))
      .where(
        and(
          eq(live.recordType, recordType),
          inArray(live.recordId, chunk),
          eq(live.draft, false),
        ),
      )
      .orderBy(live.recordId, live.field, desc(liveSet.madeAt), desc(live.id))
      .as("last_live");
    const rows = await transaction
      .select({
        change: changes,
        madeBy: changeSets.madeBy,
        roleId: changeSets.madeAsRoleId,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .leftJoin(
        lastLive,
        and(
          eq(lastLive.recordId, changes.recordId),
          eq(lastLive.field, changes.field),
        ),
      )
      .where(
        and(
          eq(changes.recordType, recordType),
          inArray(changes.recordId, chunk),
          eq(changes.draft, true),
          // Changes nobody else sees yet are no part of the published draft.
          eq(changeSets.private, false),
          notGivenUp,
          changesShared,
          or(
            isNull(lastLive.id),
            sql`${placeMade(lastLive.madeAt, lastLive.id)} < ${placeMade(changeSets.madeAt, changes.id)}`,
          ),
        ),
      )
      .orderBy(...madeInOrder);
    for (const { change, madeBy, roleId } of rows) {
      found.set(change.recordId, [
        ...(found.get(change.recordId) ?? []),
        change,
      ]);
      roles.set(`${change.recordId} ${String(madeBy)}`, roleId);
    }
  }
  const changesOf = (id: string) => draftAsRejected(found.get(id) ?? []);
  return {
    changesOf,
    tierOf: (id) => {
      const tiers = new Map(
        changesOf(id).map(({ field, tier }) => [field, storedTier(tier)]),
      );
      const most = mostSensitive([...tiers.values()]);
      return (field) => tiers.get(field) ?? most;
    },
    roleOf: (id, userId) => roles.get(`${id} ${userId}`) ?? null,
  };
}
