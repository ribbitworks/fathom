// SPDX-License-Identifier: Apache-2.0

// A user's private changes to drafts: listing and publishing them, all at once or those chosen.
// Part of the data access layer.

import {
  changes,
  changeSets,
  type Database,
  drafts,
  privateChanges,
  type Reader,
  type Transactor,
} from "@fathom/db";
import {
  draftKey,
  publishableAmong,
  seesField,
  type Unpublished,
  type UnpublishedPublish,
  type UnpublishedPublished,
} from "@fathom/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { type Actor } from "../access.ts";
import { type Change, type Transaction } from "./changes.ts";
import { reasonTold, wantsNoDraft } from "./draft-records.ts";
import { seenByOthers } from "./private-conflicts.ts";
import { onlyTakesBack, takesValues } from "./private-set-backs.ts";
import { stillToSubmit } from "./open-sets.ts";
import { changesShared, latestFirst } from "./history-order.ts";
import { lockDrafts } from "./drafts.ts";
import { carryDated } from "./feature-team-later.ts";
import { removeEmptyOrders } from "./lists.ts";
import { editsDraft } from "./draft-editors.ts";
import { changeKey, linksAmong, usesAmong } from "./unpublished-uses.ts";
import {
  openDraftChanges,
  orders,
  ownDrafts,
  ownRows,
  readGoing,
  readVersions,
  removeRows,
  requireDrafting,
  type Row,
  subjectOf,
  versionOf,
  type Versions,
} from "./private-versions.ts";
import { withValuesKept } from "./private-conflict-answers.ts";
import { type SidesKept } from "./private-resolutions.ts";
import { refuseMisfits } from "./publish-checks.ts";
import { readToday } from "./settings.ts";
import {
  beginOverGone,
  discardPrivateOfGone,
  readPrivateBefore,
} from "./private-gone.ts";
import { withoutRemovedColumns } from "./private-removed-columns.ts";
import { heldKeys, readHolds } from "./draft-holds.ts";
import { refuseColumnsPastCap } from "./column-checks.ts";
import { markPublished, partSubmitted } from "./submitted-sets.ts";

// Whether a private change only sets a published draft's values back to the live ones.
const setsBack = (versions: Versions, row: Row): boolean =>
  onlyTakesBack(row) &&
  seenByOthers(versions, row).published?.action === "changed";

// The user's unpublished changes, newest first: by the last change made to each record.
export async function readUnpublished(
  database: Database,
  actor: Actor,
): Promise<Unpublished> {
  requireDrafting(actor);
  return database.transaction(
    async (transaction) => {
      const userId = actor.user.id;
      const rows = await ownRows(transaction, userId);
      // By when each record was last changed, as the change history orders it, so a copy of a change
      // set parted as a record went stays where its original was.
      const last = transaction
        .selectDistinctOn([changes.recordType, changes.recordId], {
          recordType: changes.recordType,
          recordId: changes.recordId,
          madeAt: sql`${changeSets.madeAt}`.as("made_at"),
          id: sql`${changes.id}`.as("id"),
        })
        .from(changes)
        .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
        .where(stillToSubmit(userId))
        .orderBy(changes.recordType, changes.recordId, ...latestFirst)
        .as("last");
      const latest = await transaction
        .select({ recordType: last.recordType, recordId: last.recordId })
        .from(last)
        .orderBy(desc(last.madeAt), desc(last.id));
      const placeOf = new Map(
        latest.map(({ recordType, recordId }, place) => [
          draftKey(recordType, recordId),
          place,
        ]),
      );
      const versions = await readVersions(transaction, userId, rows);
      // Every unpublished draft is saved with the changes that make it.
      const place = (row: Row) => placeOf.get(changeKey(row)) as number;
      const newest = [...rows].sort(
        (first, second) => place(first) - place(second),
      );
      const linked = linksAmong(
        await ownDrafts(transaction, userId, versions, "publish"),
        newest,
      );
      const holds = await readHolds(transaction, actor, versions, rows);
      return {
        changes: linked.map(({ change: row, key, uses }) => {
          const hold = holds.get(key);
          const reason = reasonTold(row.reason);
          return {
            subject: subjectOf(versions, row, actor),
            ...(onlyTakesBack(row) ? { discarded: true } : {}),
            ...(setsBack(versions, row) ? { setBack: true } : {}),
            ...(row.reason === null ? {} : { rejected: true }),
            ...(reason === null ? {} : { reason }),
            ...(hold === undefined
              ? {}
              : {
                  heldBy: {
                    names: hold.names,
                    submittedAt: hold.submittedAt.toISOString(),
                  },
                }),
            ...(orders.has(row.recordType) || onlyTakesBack(row)
              ? {}
              : { action: row.action as Change["action"] }),
            key,
            linked: uses,
          };
        }),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
// The records a change set changed the drafts of that the user still has private changes to, leaving
// out those a discard took only some of their private changes from, whose others are their own.
export const stillPrivateIn = (
  reader: Reader,
  userId: string,
  changeSetId: string,
) =>
  reader
    .select({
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
    .where(
      and(
        eq(changes.changeSetId, changeSetId),
        eq(changes.draft, true),
        changesShared,
      ),
    );

// A change submitted at once, such as a discard or its undo, by change key: the records it changed,
// and those whose drafts a discard was asked to take away.
export interface AtOnce {
  changed: ReadonlySet<string>;
  discarded: ReadonlySet<string>;
}

// Whether a change submitted at once takes the record's draft away, which no draft holds, since who
// may discard one is the discard rule's. A change only going with it is held as any other.
const takesAway = (atOnce: AtOnce | undefined, row: Row): boolean => {
  const key = changeKey(row);
  return (
    atOnce !== undefined &&
    (atOnce.discarded.has(key) ||
      (wantsNoDraft(row) && atOnce.changed.has(key)))
  );
};

// Those of the changes going that the actor's role may publish and no other account's waiting draft
// holds, with every change each needs, how many are left for a role that may, and how many wait for
// another's draft. A change made as the role in use is its own, with whatever moved with it, such as
// the releases a cycle's new length moves; one made under another of the user's roles is published
// only by a role that may make its kind, since a session acts as one role and only that role's
// permissions apply.
async function publishableBy(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  going: readonly Row[],
  atOnce: AtOnce | undefined,
): Promise<{ rows: Row[]; left: number; waiting: number }> {
  const open = await openDraftChanges(transaction, actor.user.id);
  const madeAsOther = new Set(
    open
      .filter(({ madeAsRoleId }) => madeAsRoleId !== actor.roleId)
      .map(changeKey),
  );
  // A column's draft is judged by the column's table; no other row has a column to give.
  const mayMake = (row: Row) =>
    editsDraft(
      actor,
      row.recordType,
      versionOf(versions, "field", row.recordId),
    );
  const refused = going
    .filter((row) => madeAsOther.has(changeKey(row)) && !mayMake(row))
    .map(changeKey);
  const held = await heldKeys(
    transaction,
    actor,
    versions,
    going.filter((row) => !takesAway(atOnce, row)),
  );
  if (refused.length === 0 && held.length === 0) {
    return { rows: [...going], left: 0, waiting: 0 };
  }
  const uses = usesAmong(
    await ownDrafts(transaction, actor.user.id, versions, "publish", open),
    going,
  );
  const keys = going.map(changeKey);
  const mayGo = publishableAmong(uses, keys, refused);
  const kept = publishableAmong(uses, keys, [...refused, ...held]);
  return {
    rows: going.filter((row) => kept.has(changeKey(row))),
    left: going.length - mayGo.size,
    waiting: mayGo.size - kept.size,
  };
}

// Publishes the actor's unpublished drafts a request chooses, with those they use, or every one when
// it chooses none, all together or none, of those the actor's role may publish and no other account's
// waiting draft holds, and returns how many records' changes it published, how many it left for
// another role and how many wait for another's draft. A field someone else changed
// since the actor's change began is published only once the request says which value to keep.
export async function publishUnpublished(
  database: Transactor,
  actor: Actor,
  chosen?: UnpublishedPublish,
  // The sides kept of each clash, where not those the request chose, such as the user's own for a
  // change submitted at once.
  sides?: SidesKept,
  atOnce?: AtOnce,
): Promise<UnpublishedPublished> {
  requireDrafting(actor);
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const userId = actor.user.id;
    const readingGoing = () =>
      readGoing(transaction, userId, chosen?.drafts, "publish");
    let going = await readingGoing();
    if (!seesField(actor, "featureTeamDates")) {
      await carryDated(
        transaction,
        userId,
        going.rows
          // A discard was made over the drafts as they stand, so the lead it leaves isn't its maker's.
          .filter(
            (row) =>
              row.recordType === "feature-team" &&
              atOnce?.discarded.has(changeKey(row)) !== true,
          )
          .map(({ recordId }) => recordId),
        await readToday(transaction),
      );
      going = await readingGoing();
    }
    const { rows, left, waiting } = await publishableBy(
      transaction,
      actor,
      going.versions,
      going.rows,
      atOnce,
    );
    const counts = { left, ...(waiting > 0 ? { waiting } : {}) };
    if (rows.length === 0) return { total: 0, ...counts };
    const current = await withoutRemovedColumns(
      transaction,
      actor,
      going.versions,
      rows,
    );
    const kept = await withValuesKept(
      transaction,
      actor,
      current.versions,
      current.rows,
      sides ?? chosen?.resolutions ?? [],
      current.givenUp,
    );
    await refuseMisfits(transaction, actor, kept.versions, kept.rows);
    const privateBefore = await readPrivateBefore(
      transaction,
      kept.rows.filter((row) =>
        takesValues(row, seenByOthers(kept.versions, row).published),
      ),
      userId,
    );
    for (const row of kept.rows) {
      const record = and(
        eq(drafts.recordType, row.recordType),
        eq(drafts.recordId, row.recordId),
      );
      if (wantsNoDraft(row)) {
        await transaction.delete(drafts).where(record);
        continue;
      }
      const draft = {
        action: row.action,
        fields: row.fields,
        state: "waiting",
        reason: null,
        writtenAt: new Date(),
      };
      await transaction
        .insert(drafts)
        .values({
          recordType: row.recordType,
          recordId: row.recordId,
          ...draft,
        })
        .onConflictDoUpdate({
          target: [drafts.recordType, drafts.recordId],
          set: draft,
        });
    }
    await refuseColumnsPastCap(transaction, kept.rows);
    const parted = await partSubmitted(transaction, actor, rows, kept);
    await removeRows(transaction, userId, rows);
    await markPublished(transaction, parted);
    await removeEmptyOrders(transaction, undefined);
    // A draft taken away leaves a record it added gone, and others' set-backs of it nothing to do.
    await discardPrivateOfGone(
      transaction,
      actor.dataClasses,
      privateBefore,
      undefined,
      beginOverGone,
    );
    return {
      total: kept.rows.length,
      ...counts,
      ...(kept.givenUp.length > 0 ? { givenUp: kept.givenUp } : {}),
    };
  });
}
