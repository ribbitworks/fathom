// SPDX-License-Identifier: Apache-2.0

// Who leads a feature team from a later day, kept from readers who don't see people's days until the
// day comes. Part of the data access layer.

import { type PeopleDays, privateChanges } from "@fathom/db";
import { type FeatureTeamChange, seesField } from "@fathom/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { type Draft, type Recorded, same, tidy } from "./draft-records.ts";
import { takeOutOwnFields, writeDraft } from "./drafts.ts";
import { readLiveTeams, readTeamDrafts } from "./feature-team-reads.ts";
import { datesPerson, recordType } from "./feature-team-records.ts";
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

// Whether a change brings a later change of lead to today, or back, with the same lead. Who leads
// today then changes, though neither version's lead does.
export const movesLeadToday = (
  before: Recorded | undefined,
  after: Recorded | undefined,
): boolean =>
  before !== undefined &&
  after !== undefined &&
  same(before.leadId, after.leadId) &&
  datesPerson(before) !== datesPerson(after);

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

// A team as it is live, with the draft its viewer sees and the team that draft makes.
interface SeenTeam {
  before: Recorded | undefined;
  draft: Pick<Draft, "fields"> | undefined;
  team: Recorded | undefined;
}

// The team someone who isn't told of people's days changes, and as it was to them. Where they ask for
// today's lead, it has the later one the published draft gives in place of any they had chosen over
// it, so nothing of theirs is left over a lead they aren't told of.
export function overLaterLead(
  { leadId }: FeatureTeamChange,
  { before, draft, team }: SeenTeam,
  published: Recorded | undefined,
): Record<"team" | "was", Recorded | undefined> {
  if (
    before === undefined ||
    team === undefined ||
    published === undefined ||
    !datesPerson(published) ||
    leadId !== text(before.leadId)
  ) {
    return { team, was: team };
  }
  const lead = { leadId: published.leadId, leadFrom: published.leadFrom };
  const over = tidy({ ...team, ...lead, hireLeadFrom: undefined });
  // A later lead who has since left is in no team shown, though still in the one they chose none over.
  const own = { ...before, ...draft?.fields };
  const choseNone =
    same(own.leadId, lead.leadId) && same(own.leadFrom, lead.leadFrom);
  return { team: over, was: choseNone ? over : team };
}

// Takes who leads a team, and from when, out of the private change of someone who isn't told of the
// later lead it holds. Left as their own, it would be shown them as today's.
export const takeOutLead = (
  transaction: Transaction,
  userId: string,
  id: string,
): Promise<boolean> =>
  takeOutOwnFields(transaction, userId, recordType, id, ["leadId", "leadFrom"]);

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

// Keeps the actor's draft of a team as wanted, as their unpublished draft. For someone who isn't told
// of a later lead, one they choose is theirs though the published draft gives the same from its day,
// so it is shown them as any they choose is.
export async function writeTeamDraft(
  transaction: Transaction,
  actor: Actor,
  id: string,
  live: Recorded | undefined,
  wanted: Recorded | undefined,
  today: string,
): Promise<void> {
  await writeDraft(transaction, actor.user.id, recordType, id, live, wanted);
  if (!seesField(actor, "featureTeamDates")) {
    await carryDated(transaction, actor.user.id, [id], today);
  }
}
