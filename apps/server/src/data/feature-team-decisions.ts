// SPDX-License-Identifier: Apache-2.0

// Deciding feature teams' drafts: checking the Approver may see them, then approving them, making
// the live teams, their leads and their members, or rejecting them. Part of the data access layer.

import {
  drafts,
  featureTeamLeads,
  featureTeamMemberships,
  featureTeams,
  inChunks,
} from "@fathom/db";
import { seesEmployment } from "@fathom/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { type Actor, mostSensitive, requirePermission } from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { type Change, type Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  draftFields,
  draftTier,
  refuseRejected,
  rejectionChange,
  unseenDraft,
} from "./draft-records.ts";
import { rejectedIn } from "./rejected-drafts.ts";
import { removePrivateLinksTo } from "./linked-records.ts";
import {
  type DraftedMembership,
  membershipChanges,
  readLiveTeams,
  readMembers,
  readTeamDrafts,
} from "./feature-team-reads.ts";
import { recordType } from "./feature-team-records.ts";
import { refuseRemovingNamed } from "./records.ts";
import {
  type DayRefusal,
  type DayRefusals,
  type Everyone,
  isPlannedHire,
  leadDatesOf,
  type MemberDay,
} from "./feature-team-rules.ts";
import {
  draftHoldsNotStarted,
  featureTeamTier,
  peopleNamed,
  seesTeamField,
  withoutLeavers,
} from "./feature-team-sight.ts";
import { text } from "./reporting.ts";
import {
  refuseDaysOutOfOrder,
  refuseOutsideEmployment,
  refusePlannedHireDays,
} from "./feature-team-days.ts";
import { teamChanges } from "./feature-teams.ts";

const nameIn = (everyone: Everyone, memberId: string) =>
  String(everyone.get(memberId)?.preferredName);

// An Approver has no day to choose, so is told which day no longer fits, and what to do about it.
const refusalWhenApproving =
  (teamNames: ReadonlyMap<string, string>, everyone: Everyone) =>
  (fact: string): DayRefusal =>
  ({ teamId, memberId }) =>
    `${nameIn(everyone, memberId)}'s day in the draft of ${String(teamNames.get(teamId))} ${fact}; reject the draft so it can be changed`;

function refusalsWhenApproving(
  teamNames: ReadonlyMap<string, string>,
  everyone: Everyone,
): DayRefusals {
  const refusal = refusalWhenApproving(teamNames, everyone);
  return {
    outOfOrder: refusal(
      "no longer comes after the last time they joined or left it",
    ),
    beforeStart: refusal("is now before their start date"),
    afterEnd: refusal("is now after their end date"),
    beforeExpected: (day, month) =>
      refusal(
        `is now before ${month}, the month ${nameIn(everyone, day.memberId)} is expected`,
      )(day),
  };
}

// Refuses a lead from the day another is already approved to take over from, whom a drafter who
// doesn't see people's days couldn't be told of.
async function refuseLeadsReplaced(
  transaction: Transaction,
  leadDays: readonly MemberDay[],
  refusal: (fact: string) => DayRefusal,
): Promise<void> {
  for (const day of leadDays) {
    const [taken] = await transaction
      .select({ teamId: featureTeamLeads.teamId })
      .from(featureTeamLeads)
      .where(
        and(
          eq(featureTeamLeads.teamId, day.teamId),
          eq(featureTeamLeads.fromDate, day.from),
        ),
      );
    if (taken !== undefined) {
      throw new ConflictError(refusal("no longer fits")(day));
    }
  }
}

// The columns a lead record names its lead in: a person's, a planned hire's, or neither for none.
const leadColumns = (leadId: string | null, everyone: Everyone) =>
  leadId !== null && isPlannedHire(everyone, leadId)
    ? { leadId: null, leadPlannedHireId: leadId }
    : { leadId, leadPlannedHireId: null };

// Writes the records joining and leaving teams, each replacing any its member has on that team from
// the same day, a person's by person and a planned hire's by planned hire.
async function writeMemberships(
  transaction: Transaction,
  records: readonly DraftedMembership[],
  everyone: Everyone,
): Promise<void> {
  const ofHires = records.filter(({ memberId }) =>
    isPlannedHire(everyone, memberId),
  );
  const ofPeople = records.filter((record) => !ofHires.includes(record));
  for (const [held, column, memberOf] of [
    [
      ofPeople,
      featureTeamMemberships.personId,
      (memberId: string) => ({ personId: memberId }),
    ],
    [
      ofHires,
      featureTeamMemberships.plannedHireId,
      (memberId: string) => ({ plannedHireId: memberId }),
    ],
  ] as const) {
    for (const chunk of inChunks(held)) {
      await transaction
        .insert(featureTeamMemberships)
        .values(
          chunk.map(({ teamId, memberId, member, fromDate }) => ({
            teamId,
            member,
            fromDate,
            ...memberOf(memberId),
          })),
        )
        .onConflictDoUpdate({
          target: [
            featureTeamMemberships.teamId,
            column,
            featureTeamMemberships.fromDate,
          ],
          set: { member: sql`excluded.member` },
        });
    }
  }
}

// Checks the actor may approve or reject the drafts of the teams asked for, and reads them with the
// teams as they are live and everyone they name. A draft holding Personal days, or changing
// someone who has not started, needs an Approver who sees them.
async function seenTeams(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
) {
  requirePermission(actor, "feature-teams:view");
  const found = await readTeamDrafts(transaction, ids);
  if (found.size !== ids.length) {
    throw new NotFoundError(
      "One of these feature teams has no draft; refresh to see the latest",
    );
  }
  const live = (await readLiveTeams(transaction, today, { ids })).teams;
  const everyone = await readMembers(
    transaction,
    [...found].flatMap(([id, draft]) => [
      ...peopleNamed(live.get(id)),
      ...peopleNamed(drafted(live.get(id), draft)),
    ]),
    today,
    undefined,
  );
  const seesPeople = seesEmployment(actor);
  for (const [id, draft] of found) {
    const before = live.get(id);
    if (
      !draftFields(before, draft).every(seesTeamField(actor)) ||
      (!seesPeople &&
        draftHoldsNotStarted(before, drafted(before, draft), everyone))
    ) {
      throw new ForbiddenError(unseenDraft);
    }
  }
  return { found, live, everyone };
}

// Checked before any drafts are approved or rejected.
export async function checkTeamsAsked(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
): Promise<void> {
  if (ids.length > 0) await seenTeams(transaction, actor, ids, today);
}

// Makes the live teams as their drafts make them, and returns the changes recorded: each member
// added joins, and each removed leaves, from the day their draft gives, or from today. Anyone among
// a draft's members or its lead who has left by now is left out.
export async function approveTeamsIn(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
): Promise<Change[]> {
  if (ids.length === 0) return [];
  const { found, live, everyone } = await seenTeams(
    transaction,
    actor,
    ids,
    today,
  );
  refuseRejected(found.values());
  const made: Change[] = [];
  const records: DraftedMembership[] = [];
  const leadRecords: (typeof featureTeamLeads.$inferInsert)[] = [];
  const leadDays: MemberDay[] = [];
  const days: MemberDay[] = [];
  const teamNames = new Map<string, string>();
  for (const id of ids) {
    const before = live.get(id);
    const draft = found.get(id) as Draft;
    const after = drafted(before, draft);
    const team = after && withoutLeavers(after, everyone);
    made.push(
      ...teamChanges(id, draft.action, before, team, actor.dataClasses),
    );
    if (team === undefined) {
      // A removal sent again after it was rejected may meanwhile be named, as a rejected removal
      // keeps the team.
      await refuseRemovingNamed(transaction, "feature-team", [id], actor);
      await removePrivateLinksTo(transaction, [{ type: recordType, id }]);
      await transaction.delete(featureTeams).where(eq(featureTeams.id, id));
      continue;
    }
    const row = { name: String(team.name) };
    teamNames.set(id, row.name);
    if (before === undefined) {
      await transaction.insert(featureTeams).values({ id, ...row });
    } else {
      await transaction
        .update(featureTeams)
        .set(row)
        .where(eq(featureTeams.id, id));
    }
    const leadId = text(team.leadId);
    const wasLead = text(before?.leadId);
    if (leadId !== wasLead) {
      const [leadDay] = Object.values(leadDatesOf(team));
      leadRecords.push({
        teamId: id,
        ...leadColumns(leadId, everyone),
        fromDate: leadDay ?? today,
      });
      if (leadId !== null && leadDay !== undefined) {
        leadDays.push({ teamId: id, memberId: leadId, from: leadDay });
      }
    }
    const joiningAndLeaving = membershipChanges(id, before, team, today);
    records.push(...joiningAndLeaving.records);
    days.push(...joiningAndLeaving.days);
  }
  const refusals = refusalsWhenApproving(teamNames, everyone);
  await refuseDaysOutOfOrder(transaction, days, everyone, refusals);
  // A planned hire's day given none in the draft is today, which may now be before the month it's
  // expected, as its target date may have moved.
  refusePlannedHireDays(
    records.flatMap(({ teamId, memberId, member, fromDate }) =>
      member ? [{ teamId, memberId, from: fromDate }] : [],
    ),
    everyone,
    refusals,
  );
  for (const day of leadDays) refuseOutsideEmployment(day, everyone, refusals);
  await refuseLeadsReplaced(
    transaction,
    leadDays.filter(({ from }) => from > today),
    refusalWhenApproving(teamNames, everyone),
  );
  await writeMemberships(transaction, records, everyone);
  for (const chunk of inChunks(leadRecords)) {
    await transaction
      .insert(featureTeamLeads)
      .values(chunk)
      .onConflictDoUpdate({
        target: [featureTeamLeads.teamId, featureTeamLeads.fromDate],
        set: {
          leadId: sql`excluded.lead_id`,
          leadPlannedHireId: sql`excluded.lead_planned_hire_id`,
        },
      });
  }
  for (const chunk of inChunks([...ids])) {
    await transaction
      .delete(drafts)
      .where(
        and(eq(drafts.recordType, recordType), inArray(drafts.recordId, chunk)),
      );
  }
  return made;
}

// Rejects the drafts of the teams asked for, with a reason, and returns the changes recorded.
export async function rejectTeamsIn(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  reason: string,
  today: string,
): Promise<Change[]> {
  if (ids.length === 0) return [];
  const { found, live, everyone } = await seenTeams(
    transaction,
    actor,
    ids,
    today,
  );
  const made: Change[] = [];
  for (const id of ids) {
    const draft = found.get(id) as Draft;
    const before = live.get(id);
    const tier = mostSensitive([
      draftTier(featureTeamTier(actor.dataClasses), before, draft),
      draftHoldsNotStarted(before, drafted(before, draft), everyone)
        ? actor.dataClasses.startDate
        : "general",
    ]);
    made.push(...rejectionChange(recordType, id, draft, reason, tier));
  }
  await rejectedIn(transaction, actor, recordType, ids, reason, (id) =>
    live.get(id),
  );
  return made;
}
