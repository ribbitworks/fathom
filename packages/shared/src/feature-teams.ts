// SPDX-License-Identifier: Apache-2.0

// Feature teams: the people and planned hires working on a set of related features, apart from
// reporting lines.

import { z } from "zod";
import { addDays, addMonths } from "./cycles.ts";
import { daySchema, isFirstOfMonth, monthOf, monthSchema } from "./days.ts";
import {
  draftActionSchema,
  draftShape,
  draftStateSchema,
  sharedDraftOf,
} from "./drafts.ts";
import { paletteColourSchema } from "./palette.ts";
import { keyNumberSchema } from "./record-keys.ts";

// The headings of a team's own columns that name one thing each.
export const featureTeamColumnNames = {
  name: "Name",
  leadId: "Feature lead",
} as const;

export const featureTeamLengths = { name: 60 } as const;

const name = z.string().trim().min(1).max(featureTeamLengths.name);

const teamLiveSchema = z.object({
  name: z.string().optional(),
  leadId: z.string().nullable().optional(),
});

// A team's draft, as the reader may see it: whether it adds, changes, or removes the team, the
// fields it changes, and their live values, which a draft adding the team has none of, and the
// published draft a private one stands over.
export const featureTeamDraftSchema = z.object({
  action: draftActionSchema,
  changed: z.array(z.string()),
  live: teamLiveSchema,
  shared: sharedDraftOf(teamLiveSchema),
  // The day the draft's change of lead takes effect, for readers who see Personal details, when a
  // person leads live or is made the lead.
  leadDay: daySchema.optional(),
  // The day a planned hire takes over from another as the lead, for every reader, since it is
  // General and never a target date.
  hireLeadDay: daySchema.optional(),
  ...draftShape,
});

export type FeatureTeamDraft = z.infer<typeof featureTeamDraftSchema>;

// Who fills a hire is sent only to readers who see Personal details, since it reveals a reporting
// line to come; to others the hire is not yet filled, as its placeholder is.
export const teamHireSchema = z.object({
  keyNumber: keyNumberSchema,
  shownId: z.string().optional(),
  expected: monthSchema,
  undated: z.literal(true).optional(),
  filledBy: z
    .object({ id: z.string(), name: z.string(), starts: daySchema.optional() })
    .optional(),
});

export type TeamHire = z.infer<typeof teamHireSchema>;

// A feature team as the reader sees it, as its draft, if any, makes it, with the draft beside. Its
// members are whoever is allocated to its work on the day read, which no draft changes.
export const featureTeamSchema = z.object({
  id: z.string(),
  keyNumber: keyNumberSchema,
  name: z.string(),
  leadId: z.string().nullable(),
  // The colour of its cards on the feature team chart; null unless it has one the palette has.
  colour: paletteColourSchema.nullable(),
  // Its members the reader sees, people and planned hires, by identifier.
  members: z.array(z.string()),
  // The name of each person and planned hire on the team, drafted or live, whom the reader sees, by
  // identifier: a planned hire's placeholder name, as People names it.
  names: z.record(z.string(), z.string()),
  // Each of those it names that is a planned hire, drafted or live, by identifier.
  hires: z.record(z.string(), teamHireSchema).optional(),
  // The day each planned hire on the team, as approved, joined it, and the day a planned hire
  // leading it started to, for every reader, since a planned hire's days are General.
  hiresFrom: z.record(z.string(), daySchema).optional(),
  hireLeadFrom: daySchema.optional(),
  // The month from which it has no members, past or planned, if there is one.
  disbandedFrom: monthSchema.optional(),
  draft: featureTeamDraftSchema.optional(),
});

export type FeatureTeam = z.infer<typeof featureTeamSchema>;

export const featureTeamsSchema = z.object({
  teams: z.array(featureTeamSchema),
});

export type FeatureTeams = z.infer<typeof featureTeamsSchema>;

const managerSchema = z.object({ id: z.string(), name: z.string() });

// Each month with a team, and the teams then, by identifier.
const monthTeams = z.record(monthSchema, z.array(z.string()));

// Who was on which team, month by month, as approved allocations make it, people and planned hires.
// Which teams someone was on in a month is General; the months outside someone's employment are
// given only to readers who see Personal details.
export const teamMonthsSchema = z.object({
  months: z.array(monthSchema),
  teams: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      colour: paletteColourSchema.nullable(),
    }),
  ),
  people: z.array(
    z.object({
      id: z.string(),
      preferredName: z.string(),
      manager: managerSchema.nullable(),
      // Whom the person reported to each month, for roles that group by manager.
      managers: z.record(monthSchema, managerSchema.nullable()).optional(),
      teams: monthTeams,
      outside: z.array(monthSchema).optional(),
      // The name a draft gives the person, and how the draft stands, as People tells the reader of
      // it: only to readers who see people.
      rename: z
        .object({
          name: z.string(),
          state: draftStateSchema,
          unpublished: z.literal(true).optional(),
        })
        .optional(),
    }),
  ),
  // Each planned hire not yet filled, on teams from the month it's expected: every one for readers
  // who see people, and only those on a team for others. Its name, manager and months come with the
  // hire itself, from the org chart. Always sent; a reply without it has no hire on any team.
  hires: z.array(z.object({ id: z.string(), teams: monthTeams })).optional(),
});

export type TeamMonths = z.infer<typeof teamMonthsSchema>;

// A record of someone joining or leaving a team, with their end date, if it counts.
export interface MembershipRecord {
  member: boolean;
  fromDate: string;
  endDate: string | null;
}

// The first day someone is off a team, from their records, earliest first: the day they leave or
// the day after their end date, whichever comes first; undefined while nothing takes them off it.
function firstDayOff(records: readonly MembershipRecord[]): string | undefined {
  const latest = records.at(-1);
  if (latest === undefined) return undefined;
  const afterEnd =
    latest.endDate === null ? undefined : addDays(latest.endDate, 1);
  if (latest.member) return afterEnd;
  return afterEnd !== undefined && afterEnd < latest.fromDate
    ? afterEnd
    : latest.fromDate;
}

// The month a team disbands from, given each member's records: the first whole month with none of
// them on it from then on, past or planned; undefined if someone stays, or it has had no members.
export function disbandedMonth(
  people: readonly (readonly MembershipRecord[])[],
): string | undefined {
  let lastOff: string | undefined;
  for (const records of people) {
    const off = firstDayOff(records);
    if (off === undefined) return undefined;
    if (lastOff === undefined || off > lastOff) lastOff = off;
  }
  if (lastOff === undefined) return undefined;
  return monthOf(isFirstOfMonth(lastOff) ? lastOff : addMonths(lastOff, 1));
}

// Adds a feature team, with its lead or none, who leads from the day given, or from today. A day
// other than today that dates a person needs Personal details, and an earlier one the right to
// change them.
export const featureTeamRequestSchema = z.object({
  name,
  leadId: z.uuid().nullable().default(null),
  from: daySchema.optional(),
});

export type FeatureTeamRequest = z.infer<typeof featureTeamRequestSchema>;

// Changes a feature team: renames it, or chooses its lead or none, from the day given, or from
// today, with the same needs as above.
export const featureTeamChangeSchema = z.object({
  name: name.optional(),
  leadId: z.uuid().nullable().optional(),
  from: daySchema.optional(),
});

export type FeatureTeamChange = z.infer<typeof featureTeamChangeSchema>;
