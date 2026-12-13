// SPDX-License-Identifier: Apache-2.0

// Who leads a feature team from a later day, kept from readers who don't see people's days until the
// day comes. Part of the data access layer.

import { type PeopleDays, privateChanges } from "@fathom/db";
import type { FeatureTeamChange } from "@fathom/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import { readLiveTeams, readTeamDrafts } from "./feature-team-reads.ts";
import { recordType } from "./feature-team-records.ts";
import { daysIn } from "./feature-team-rules.ts";
import { text } from "./reporting.ts";

// The days a change of a team's lead gives people, as the history keeps them beside it, where either
// version gives any, with who leads live, where known.
export function peopleDaysOf(
  field: string,
  before: Recorded | undefined,
  after: Recorded | undefined,
  live?: Recorded,
): { peopleDays?: PeopleDays } {
  if (field !== "leadId") return {};
  const days = { old: daysIn(before?.leadFrom), new: daysIn(after?.leadFrom) };
  if (Object.values(days).every((given) => Object.keys(given).length === 0)) {
    return {};
  }
  return {
    peopleDays:
      live !== undefined ? { ...days, leadUntil: text(live.leadId) } : days,
  };
}

// The live team with only the lead its draft gives from a day of their own, which is what a discard
// by someone who isn't told of it leaves.
export function datedPart(live: Recorded, team: Recorded): Recorded {
  const datesLead =
    Object.keys(daysIn(team.leadFrom)).length > 0 &&
    text(team.leadId) !== text(live.leadId);
  return datesLead
    ? { ...live, leadId: team.leadId, leadFrom: team.leadFrom }
    : live;
}

// A change to a team by someone who isn't told of people's days, without choosing today's lead
// over a later one the draft gives, which is already so today.
export function askedOfToday(
  change: FeatureTeamChange,
  live: Recorded | undefined,
  team: Recorded | undefined,
): FeatureTeamChange {
  const { leadId, ...rest } = change;
  const isLeadLater = Object.keys(daysIn(team?.leadFrom)).length > 0;
  const keepsLead = isLeadLater && leadId === text(live?.leadId);
  return leadId === undefined || keepsLead ? rest : { ...rest, leadId };
}

interface TeamChange {
  fields: Recorded;
  startedFrom: Recorded;
}

// A private change to a team as if begun over the lead the published draft dates, for a maker who
// isn't told of it, so publishing neither asks about it nor loses it. A lead its maker chose, over
// one the draft dates or that one themselves, leads from today.
export function overDated<Change extends TeamChange>(
  change: Change,
  published: Recorded,
): Change {
  const { fields, startedFrom } = change;
  // Whose day it is: the new lead's, or the old one's where none replaces them.
  const datedLead = (team: Recorded) =>
    Object.keys(daysIn(team.leadFrom)).at(0);
  const datesLead = datedLead(published) !== undefined;
  // A lead begun over that the draft no longer gives, once discarded or taken back, was never shown.
  const isLeadGone =
    datedLead(startedFrom) !== undefined &&
    startedFrom.leadId !== published.leadId;
  const isLeadOwn = Object.hasOwn(startedFrom, "leadId")
    ? (datesLead && startedFrom.leadId === published.leadId) || isLeadGone
    : datesLead && datedLead(startedFrom) === datedLead(published);
  if (!isLeadOwn) return change;
  return {
    ...change,
    fields: { ...fields, leadFrom: undefined },
    startedFrom: {
      ...startedFrom,
      leadId: published.leadId,
      leadFrom: published.leadFrom,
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
    const now = overDated(row, {
      ...live,
      ...drafts.get(row.recordId)?.fields,
    });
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
