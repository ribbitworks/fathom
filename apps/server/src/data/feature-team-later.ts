// SPDX-License-Identifier: Apache-2.0

// Who joins, leaves or leads a feature team from a later day, kept from readers who don't see
// people's days until the day comes. Part of the data access layer.

import { type PeopleDays, privateChanges } from "@fathom/db";
import type { FeatureTeamChange } from "@fathom/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import { readLiveTeams, readTeamDrafts } from "./feature-team-reads.ts";
import { recordType } from "./feature-team-records.ts";
import { daysIn, daysKept, membersOf } from "./feature-team-rules.ts";
import { afterMoves, keepTeamsUpToDate } from "./feature-team-scheduled.ts";
import { text } from "./reporting.ts";

// The people's days a team gives for each field saying who is on it or leads it.
const peopleDayField = new Map([
  ["members", "memberFrom"],
  ["leadId", "leadFrom"],
]);

// The days a change to a team's members or lead gives people, as the history keeps them beside it,
// where either version gives any, with who leads live, where known, for a change of lead.
export function peopleDaysOf(
  field: string,
  before: Recorded | undefined,
  after: Recorded | undefined,
  live?: Recorded,
): { peopleDays?: PeopleDays } {
  const dayField = peopleDayField.get(field);
  if (dayField === undefined) return {};
  const daysOf = (team: Recorded | undefined) =>
    daysIn(new Map(Object.entries(team ?? {})).get(dayField));
  const days = { old: daysOf(before), new: daysOf(after) };
  if (Object.values(days).every((given) => Object.keys(given).length === 0)) {
    return {};
  }
  return {
    peopleDays:
      field === "leadId" && live !== undefined
        ? { ...days, leadUntil: text(live.leadId) }
        : days,
  };
}

// A team without the days its draft gives people it doesn't move, as where a change began before it.
export function withOwnDays(
  team: Recorded,
  live: Recorded | undefined,
): Recorded {
  const moves = (memberId: string) =>
    membersOf(team).includes(memberId) !== membersOf(live).includes(memberId);
  return { ...team, memberFrom: daysKept(team.memberFrom, moves) ?? null };
}

// The live team with only what its draft gives people from a day of their own, which is what a
// discard by someone who isn't told of them leaves.
export function datedPart(live: Recorded, team: Recorded): Recorded {
  const dated = Object.keys(daysIn(team.memberFrom));
  const { members } = afterMoves(
    { members: membersOf(live) },
    dated.map((memberId) => ({
      memberId,
      member: membersOf(team).includes(memberId),
    })),
  );
  const isMember = (memberId: string | null) =>
    memberId === null || membersOf({ members }).includes(memberId);
  const leadId = text(live.leadId);
  const datesLead =
    Object.keys(daysIn(team.leadFrom)).length > 0 &&
    text(team.leadId) !== leadId &&
    isMember(text(team.leadId));
  return {
    ...live,
    members,
    ...(dated.length === 0 ? {} : { memberFrom: team.memberFrom }),
    // A lead who leaves from a day leaves the team with none from then.
    ...(leadId === null || isMember(leadId)
      ? {}
      : {
          leadId: null,
          leadFrom: daysKept(team.memberFrom, (one) => one === leadId),
        }),
    ...(datesLead ? { leadId: team.leadId, leadFrom: team.leadFrom } : {}),
  };
}

// A change to a team by someone who isn't told of people's days, without what it asks of anyone the
// draft moves later, or of a later lead, that is already so today.
export function askedOfToday(
  change: FeatureTeamChange,
  live: Recorded | undefined,
  team: Recorded | undefined,
): FeatureTeamChange {
  const dated = daysIn(team?.memberFrom);
  const isLater = (memberId: string) => Object.hasOwn(dated, memberId);
  const isMember = (memberId: string) => membersOf(live).includes(memberId);
  const { add, remove, leadId, ...rest } = change;
  const takenOut = remove?.filter((one) => !isLater(one) || isMember(one));
  const leadsToday = text(live?.leadId);
  const isLeadLater = Object.keys(daysIn(team?.leadFrom)).length > 0;
  const takesOut = (one: unknown) => takenOut?.includes(String(one)) === true;
  // Choosing today's lead asks something where either lead is taken out with it.
  const keepsLead =
    isLeadLater &&
    leadId === leadsToday &&
    !takesOut(leadsToday) &&
    !takesOut(team?.leadId);
  // Taking out a later lead leaves today's, unless they go too.
  const takesOutLater =
    isLeadLater &&
    leadId === undefined &&
    takesOut(team?.leadId) &&
    (leadsToday === null ||
      (membersOf(team).includes(leadsToday) && !takesOut(leadsToday)));
  return {
    ...rest,
    ...(add && { add: add.filter((one) => !isLater(one) || !isMember(one)) }),
    ...(takenOut && { remove: takenOut }),
    ...(leadId === undefined || keepsLead ? {} : { leadId }),
    ...(takesOutLater ? { leadId: leadsToday } : {}),
  };
}

interface TeamChange {
  fields: Recorded;
  startedFrom: Recorded;
}

// The team a private change makes, member by member, over those the published draft dates: someone its
// maker left alone is as the draft has them, and someone its maker moved, or chose as lead, is the
// maker's own, from today.
function membersOver(
  { fields, startedFrom }: TeamChange,
  published: Recorded,
  live: Recorded | undefined,
) {
  const drafted = membersOf(published);
  const changes = Object.hasOwn(startedFrom, "members");
  const started = changes ? membersOf(startedFrom) : drafted;
  // Holding no members of its own puts them back as they are live.
  const kept = Array.isArray(fields.members) ? fields : live;
  const mine = changes ? membersOf(kept) : drafted;
  const lead = Object.hasOwn(startedFrom, "leadId")
    ? text(fields.leadId)
    : null;
  // Members put back as they are live are put back without their days.
  const undated = (memberId: string) =>
    Array.isArray(fields.members) &&
    Object.hasOwn(daysIn(startedFrom.memberFrom), memberId) &&
    !Object.hasOwn(daysIn(fields.memberFrom), memberId);
  const isMoved = (memberId: string) =>
    mine.includes(memberId) !== started.includes(memberId) ||
    memberId === lead ||
    undated(memberId);
  const dated = Object.keys(daysIn(published.memberFrom));
  const withDated = (members: readonly string[], moved: readonly string[]) =>
    membersOf(
      afterMoves(
        { members },
        moved.map((memberId) => ({
          memberId,
          member: drafted.includes(memberId),
        })),
      ),
    );
  const members = withDated(
    mine,
    dated.filter((memberId) => !isMoved(memberId)),
  );
  return {
    members:
      lead === null || members.includes(lead)
        ? members
        : [...members, lead].sort(),
    started: withDated(started, dated),
    memberFrom: daysKept(
      published.memberFrom,
      (memberId) => !isMoved(memberId),
    ),
    isAffected: dated.some(
      (memberId) =>
        started.includes(memberId) !== drafted.includes(memberId) ||
        (memberId === lead && !drafted.includes(memberId)) ||
        undated(memberId),
    ),
  };
}

// A private change to a team as if begun over those the published draft dates, for a maker who isn't
// told of them, so publishing neither asks about them nor loses them. A lead the draft gives a later
// day, whom its maker took out, isn't the lead.
export function overDated<Change extends TeamChange>(
  change: Change,
  published: Recorded,
  live: Recorded | undefined,
): Change {
  const { fields, startedFrom } = change;
  const over = membersOver(change, published, live);
  const changes = (field: string) => Object.hasOwn(startedFrom, field);
  // Whose day it is: the new lead's, or the old one's where none replaces them.
  const datedLead = (team: Recorded) =>
    Object.keys(daysIn(team.leadFrom)).at(0);
  const datesLead = datedLead(published) !== undefined;
  const isLeadOut =
    datesLead &&
    !changes("leadId") &&
    typeof published.leadId === "string" &&
    !over.members.includes(published.leadId);
  // A lead its maker chose, over one the draft dates or that one themselves, leads from today.
  const isLeadOwn =
    datesLead &&
    (changes("leadId")
      ? startedFrom.leadId === published.leadId
      : datedLead(startedFrom) === datedLead(published));
  const leadId = text(live?.leadId);
  const movesMembers = over.isAffected || isLeadOut;
  if (!movesMembers && !isLeadOwn) return change;
  return {
    ...change,
    fields: {
      ...fields,
      ...(movesMembers
        ? { members: over.members, memberFrom: over.memberFrom }
        : {}),
      ...(isLeadOut
        ? { leadId: over.members.includes(String(leadId)) ? leadId : null }
        : {}),
      ...(isLeadOut || isLeadOwn ? { leadFrom: undefined } : {}),
    },
    startedFrom: {
      ...startedFrom,
      ...(movesMembers
        ? {
            members: over.started,
            memberFrom: published.memberFrom ?? null,
          }
        : {}),
      ...(isLeadOut || isLeadOwn
        ? { leadId: published.leadId, leadFrom: published.leadFrom }
        : {}),
    },
  };
}

// Takes those published drafts date into the user's private changes to the teams given, for a user
// who isn't told of them.
export async function carryDated(
  transaction: Transaction,
  userId: string,
  ids: readonly string[],
  today: string,
): Promise<void> {
  if (ids.length === 0) return;
  await keepTeamsUpToDate(transaction);
  const { teams } = await readLiveTeams(transaction, today, { ids });
  const drafts = await readTeamDrafts(transaction, ids);
  const own = and(
    eq(privateChanges.recordType, recordType),
    eq(privateChanges.userId, userId),
    inArray(privateChanges.recordId, [...ids]),
    ne(privateChanges.action, "deleted"),
  );
  for (const row of await transaction
    .select()
    .from(privateChanges)
    .where(own)) {
    const live = teams.get(row.recordId);
    const now = overDated(
      row,
      { ...live, ...drafts.get(row.recordId)?.fields },
      live,
    );
    await transaction
      .update(privateChanges)
      .set({
        fields: now.fields,
        startedFrom: now.startedFrom,
        writtenAt: new Date(),
      })
      .where(and(own, eq(privateChanges.recordId, row.recordId)));
  }
}
