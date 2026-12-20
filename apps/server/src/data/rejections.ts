// SPDX-License-Identifier: Apache-2.0

// Rejecting drafts, one at a time or several at once, each given back to its makers where it can
// be. Part of the data access layer.

import { type Database } from "@fathom/db";
import {
  draftKey,
  draftKeyParts,
  draftKeysOf,
  type DraftsRequest,
} from "@fathom/shared";
import { sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { checkAllocationsAsked } from "./allocations.ts";
import { allocationIds, deciding, type Seen, seenAsked } from "./approvals.ts";
import { type Change, recordChanges } from "./changes.ts";
import { asksForColumns, rejectColumnDrafts } from "./column-approvals.ts";
import { readDecided, refuseBeyondRole } from "./draft-deciders.ts";
import { draftKeys } from "./draft-makers.ts";
import { type Draft, draftTier, rejectionChange } from "./draft-records.ts";
import { refuseUsedAcross } from "./draft-uses.ts";
import { rejectTeamsIn } from "./feature-team-decisions.ts";
import { withFills } from "./fills.ts";
import { rejectHiresIn } from "./hire-approvals.ts";
import { recordHiringChanges } from "./hire-fields.ts";
import { asksForLists, rejectListDrafts } from "./list-approvals.ts";
import { draftTiers } from "./person-tiers.ts";
import { readOnce } from "./planning-records.ts";
import {
  beginOverGone,
  discardPrivateOfGone,
  readPrivateBefore,
} from "./private-gone.ts";
import { checkRecordsAsked } from "./projects.ts";
import { rejectRecordDrafts } from "./record-decisions.ts";
import { readRecordsState } from "./records.ts";
import { readGivenBack, rejectedIn } from "./rejected-drafts.ts";
import { readToday } from "./settings.ts";
import type { Transaction } from "./changes.ts";

// Rejects the drafts asked for, and the rest of any fill they belong to, with a reason, and returns
// the change set that recorded it: one for the drafts given back to their makers, which starts
// again who made them, else one for those rejected where they stand.
export async function rejectDrafts(
  database: Database,
  actor: Actor,
  requested: DraftsRequest,
  reason: string,
  asOf?: string,
): Promise<string | null> {
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await deciding(transaction, actor, requested, "reject");
    // Dated before what each maker gets back, so starting again who made a draft comes first.
    const {
      rows: [decided],
    } = await transaction.execute<{ at: string }>(
      sql`SELECT clock_timestamp()::text AS at`,
    );
    const madeAt = sql`${String(decided?.at)}::timestamptz`;
    // A fill is rejected whole, so every area its drafts belong to must be one the actor approves.
    const asked = await withFills(transaction, actor, requested, today);
    refuseBeyondRole(
      actor,
      (await readDecided(transaction, draftKeysOf(asked))).values(),
      "reject",
    );
    const seen =
      asked.people.length > 0
        ? await seenAsked(transaction, actor, asked.people, today)
        : undefined;
    await checkAllocationsAsked(
      transaction,
      actor,
      allocationIds(asked),
      today,
      "reject",
    );
    // Nothing is written before the records' drafts are rejected, so one read serves every step.
    const readPlan = readOnce(() => readRecordsState(transaction));
    await checkRecordsAsked(
      transaction,
      actor,
      asked.records,
      today,
      "reject",
      readPlan,
    );
    await refuseUsedAcross(transaction, asked, readPlan);
    // Read before rejecting, so a record whose addition goes back to its maker, or a value set back
    // from a draft that goes, is taken back from everyone else's private changes as they were.
    const rejecting = draftKeysOf(asked).map((key) => {
      const { kind, id } = draftKeyParts(key);
      return { recordType: kind, recordId: id };
    });
    const privateBefore = await readPrivateBefore(transaction, rejecting);
    const made = await rejectRecordDrafts(
      transaction,
      actor,
      asked.records,
      reason,
      readPlan,
    );
    // Columns first: a column's check reads the drafts of the lists it draws on, which rejecting
    // gives back to their makers.
    if (asksForColumns(asked)) {
      made.push(
        ...(await rejectColumnDrafts(transaction, actor, asked, reason)),
      );
    }
    if (asksForLists(asked)) {
      made.push(...(await rejectListDrafts(transaction, actor, asked, reason)));
    }
    if (seen !== undefined) {
      made.push(
        ...(await rejectPeopleIn(
          transaction,
          actor,
          asked.people,
          seen,
          reason,
        )),
      );
    }
    made.push(
      ...(await rejectHiresIn(transaction, actor, asked.plannedHires, reason)),
      ...(await rejectTeamsIn(
        transaction,
        actor,
        asked.featureTeams,
        reason,
        today,
      )),
    );
    await recordHiringChanges(transaction, actor.user.id, made);
    const left = await draftKeys(transaction, made);
    const stands = (change: Change) =>
      left.has(draftKey(change.recordType, change.recordId));
    const inPlace = made.filter(stands);
    const givenBack = made.filter((change) => !stands(change));
    const rejected =
      inPlace.length > 0
        ? await recordChanges(
            transaction,
            actor,
            inPlace,
            "rejection",
            undefined,
            madeAt,
          )
        : null;
    const gaveBack =
      givenBack.length > 0
        ? await recordChanges(
            transaction,
            actor,
            givenBack,
            "giving-back",
            undefined,
            madeAt,
          )
        : null;
    // An addition given back stays its adder's, with their own changes to what goes with it.
    await discardPrivateOfGone(
      transaction,
      actor.dataClasses,
      privateBefore,
      await readGivenBack(transaction, rejecting),
    );
    await beginOverGone(transaction, privateBefore);
    return gaveBack ?? rejected;
  });
}

// The rejections of the drafts of people asked for, each recorded at its draft's tier, judged with
// the columns drafted to be added as they were seen before any draft was given back.
async function rejectPeopleIn(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  { columns, found, live }: Seen,
  reason: string,
): Promise<Change[]> {
  const made: Change[] = [];
  for (const id of ids) {
    const draft = found.get(id) as Draft;
    const before = live.get(id);
    made.push(
      ...rejectionChange(
        "person",
        id,
        draft,
        reason,
        draftTier(draftTiers(columns, before, draft), before, draft),
      ),
    );
  }
  await rejectedIn(transaction, actor, "person", ids, reason, (id) =>
    live.get(id),
  );
  return made;
}
