// SPDX-License-Identifier: Apache-2.0

// Filling a planned hire on feature teams: refusing a fill while a draft of a team the hire leads, or
// one making it a lead, waits, carrying its leads to its person on approval, and what a hire's People
// row says filling it carries. Part of the data access layer.

import {
  featureTeamLeads,
  featureTeams,
  inChunks,
  people,
  type Reader,
  readInChunks,
} from "@fathom/db";
import {
  beforeFilling,
  type ClassAccess,
  byName,
  bySubject,
  type Carried,
  carriedByFill,
  type HireOnTeam,
  type HireTeam,
  inForceOrLater,
  type LeadWritten,
  leadsTodayOrLater,
  seesField,
} from "@fathom/shared";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import type { Change, Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import {
  namedTeam,
  readLeadsOfTeamsLedBy,
  readLiveTeams,
  teamDraftsOf,
} from "./feature-team-reads.ts";
import { datesPerson } from "./feature-team-records.ts";
import {
  leadsAfterEnd,
  type TeamDrafted,
  teamDraftsBlockingFill,
} from "./feature-team-rules.ts";
import { teamChanges } from "./feature-teams.ts";

export const inTeamDraftRefusal = `A draft of a feature team this planned hire leads, or one making it a lead, is waiting. ${beforeFilling(1)}`;
const laterLeadRefusal = "This planned hire can't be filled yet.";

// A team's lead record, naming a person, a planned hire, or no lead.
interface LeadRecord {
  teamId: string;
  leadId: string | null;
  fromDate: string;
}

// A team's lead records as the hire's: leading while they name it, and no longer from a record of
// another lead or of none.
const asHireLeads = (
  records: readonly LeadRecord[],
  hireId: string,
): HireOnTeam[] =>
  records.map(({ teamId, leadId, fromDate }) => ({
    teamId,
    leading: leadId === hireId,
    fromDate,
  }));

// The feature teams each planned hire given leads today or later, by name, with its records as their
// lead from today, by hire, which filling it carries. A day a lead passes to or from a person is that
// person's day, so for a reader who doesn't see the days people lead teams, a team's lead records
// stop at the first that names a person or takes over from one.
export async function readTeamsCarried(
  reader: Reader,
  hireIds: readonly string[],
  today: string,
  seesPeoplesDays: boolean,
): Promise<Map<string, HireTeam[]>> {
  if (hireIds.length === 0) return new Map();
  const hires = new Set(hireIds);
  const leadRecords = bySubject(
    await readLeadsOfTeamsLedBy(reader, hireIds),
    ({ teamId }) => teamId,
  );
  const fromToday = <Row extends { fromDate: string }>(records: Row[]) =>
    records.filter((record) => inForceOrLater(record, records, today));
  const isPerson = (leadId: string | null | undefined) =>
    typeof leadId === "string" && !hires.has(leadId);
  const withoutPeoplesDays = (records: LeadRecord[]) => {
    const kept = fromToday(records);
    const first = kept.findIndex(
      (record) =>
        isPerson(record.leadId) ||
        isPerson(records[records.indexOf(record) - 1]?.leadId),
    );
    return first === -1 ? kept : kept.slice(0, first);
  };
  const led = [...leadRecords].flatMap(([teamId, records]) =>
    hireIds.flatMap((hireId) => {
      const leads = asHireLeads(
        seesPeoplesDays ? fromToday(records) : withoutPeoplesDays(records),
        hireId,
      );
      // Another lead's days before the hire first leads carry nothing.
      const firstLed = leads.findIndex(({ leading }) => leading);
      return firstLed === -1 ||
        !leadsTodayOrLater(asHireLeads(records, hireId), today)
        ? []
        : [{ hireId, teamId, leads: leads.slice(firstLed) }];
    }),
  );
  const named = new Map<string, HireTeam["team"]>();
  for (const chunk of inChunks([...new Set(led.map(({ teamId }) => teamId))])) {
    for (const { id, name, colour } of await reader
      .select({
        id: featureTeams.id,
        name: featureTeams.name,
        colour: featureTeams.colour,
      })
      .from(featureTeams)
      .where(inArray(featureTeams.id, chunk))) {
      named.set(id, namedTeam(id, name, colour));
    }
  }
  const carried = new Map<string, HireTeam[]>();
  for (const { hireId, teamId, leads } of led) {
    carried.set(hireId, [
      ...(carried.get(hireId) ?? []),
      {
        // A lead record's team is live, since removing a team removes its lead records.
        team: named.get(teamId) as HireTeam["team"],
        leads: leads.map(({ leading, fromDate }) => ({ leading, fromDate })),
      },
    ]);
  }
  for (const teams of carried.values()) {
    teams.sort((one, other) => byName(one.team, other.team));
  }
  return carried;
}

// The teams each of the hires given leads today or later, by hire.
export async function teamsLedBy(
  reader: Reader,
  hireIds: readonly string[],
  today: string,
): Promise<Map<string, string[]>> {
  const byTeam = bySubject(
    await readLeadsOfTeamsLedBy(reader, hireIds),
    ({ teamId }) => teamId,
  );
  const led = new Map<string, string[]>();
  for (const hireId of hireIds) {
    const teams = [...byTeam].flatMap(([teamId, records]) =>
      leadsTodayOrLater(asHireLeads(records, hireId), today) ? [teamId] : [],
    );
    if (teams.length > 0) led.set(hireId, teams);
  }
  return led;
}

// The team drafts, as the editor, when given, sees them, a fill of the hire waits on, as
// teamDraftsBlockingFill sets out.
export async function teamDraftsBeforeFill(
  reader: Reader,
  hireId: string,
  today: string,
  editor: string | undefined,
): Promise<TeamDrafted[]> {
  return teamDraftsBlockingFill(
    await teamDraftsOf(reader, editor),
    (await teamsLedBy(reader, [hireId], today)).get(hireId) ?? [],
    hireId,
  );
}

// Refuses filling a planned hire while a team draft it waits on, as the editor, when given, sees
// them, remains, without saying why to someone told of none of those drafts.
export async function refuseFillingInTeamDrafts(
  reader: Reader,
  hireId: string,
  today: string,
  editor: string | undefined,
  access: ClassAccess,
): Promise<void> {
  const found = await teamDraftsBeforeFill(reader, hireId, today, editor);
  if (found.length === 0) return;
  const isToldWhy =
    seesField(access, "featureTeamDates") ||
    found.some(({ fields }) => !datesPerson(fields));
  throw new ConflictError(isToldWhy ? inTeamDraftRefusal : laterLeadRefusal);
}

// Whether filling the hire carries a team to its person: it leads one today or later.
export const carriesLeads = async (
  reader: Reader,
  hireId: string,
  today: string,
): Promise<boolean> => (await teamsLedBy(reader, [hireId], today)).size > 0;

// The changes recording what a fill carries, one for each team whose lead it carries, as a team's
// draft records the same change: the person leading from its first day.
function carriedChanges(
  actor: Actor,
  teams: ReadonlyMap<string, Recorded>,
  { leadsEnded, leads }: Carried,
): Change[] {
  return leadsEnded.flatMap(({ teamId }) => {
    // Each team a fill carries begins with the person leading it.
    const lead = leads.find((one) => one.teamId === teamId) as LeadWritten;
    // A lead record's team is live, since removing a team removes its lead records.
    const before = teams.get(teamId) as Recorded;
    return teamChanges(
      teamId,
      "changed",
      before,
      {
        ...before,
        leadId: lead.leadId,
        leadFrom: { [lead.leadId]: lead.fromDate },
      },
      actor.dataClasses,
    );
  });
}

// Who fills a hire, as approving or drafting the fill reads them.
export interface Filler {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
}

// The people given who fill hires, by identifier, as approving a fill reads them.
export const readFillers = (
  reader: Reader,
  ids: readonly string[],
): Promise<Map<string, Filler>> =>
  readInChunks(ids, async (chunk) =>
    (
      await reader
        .select({
          id: people.id,
          name: people.preferredName,
          startDate: people.startDate,
          endDate: people.endDate,
        })
        .from(people)
        .where(inArray(people.id, chunk))
    ).map((filler) => ({ id: filler.id, value: filler })),
  );

// What the fill of the hire carries to the person who fills it.
async function readCarried(
  reader: Reader,
  hireId: string,
  filler: Filler,
  today: string,
): Promise<Carried> {
  return carriedByFill(
    {
      leads: asHireLeads(await readLeadsOfTeamsLedBy(reader, [hireId]), hireId),
    },
    { id: filler.id, startDate: filler.startDate },
    today,
  );
}

// Refuses a fill that would have its person lead one of the hire's teams after their end date, as
// the refusal given says, or naming the person.
export async function refuseLeadingAfterEnd(
  reader: Reader,
  hireId: string,
  filler: Filler,
  today: string,
  refusal = `${filler.name} leaves before they would lead one of the planned hire's feature teams; change the team's lead day or ${filler.name}'s end date first`,
): Promise<void> {
  const { leads } = await readCarried(reader, hireId, filler, today);
  if (leadsAfterEnd(leads, filler.endDate)) {
    throw new ConflictError(refusal);
  }
}

// Carries the filled hire's leads to its person, from the latest of the hire's days, their start
// date and today, ends the hire's own from those days, and returns the changes recording it. Its
// person leading after their end date is refused, as the refusal given says.
export async function carryLeadsOnFill(
  transaction: Transaction,
  actor: Actor,
  hireId: string,
  filler: Filler,
  today: string,
  refusal?: string,
): Promise<Change[]> {
  await refuseLeadingAfterEnd(transaction, hireId, filler, today, refusal);
  const carried = await readCarried(transaction, hireId, filler, today);
  const { leadsEnded, leads } = carried;
  if (leadsEnded.length === 0) return [];
  const { teams } = await readLiveTeams(transaction, today, {
    ids: leadsEnded.map(({ teamId }) => teamId),
  });
  for (const { teamId, fromDate } of leadsEnded) {
    await transaction
      .delete(featureTeamLeads)
      .where(
        and(
          eq(featureTeamLeads.teamId, teamId),
          eq(featureTeamLeads.leadPlannedHireId, hireId),
          gte(featureTeamLeads.fromDate, fromDate),
        ),
      );
  }
  for (const chunk of inChunks(leads)) {
    await transaction
      .insert(featureTeamLeads)
      .values(
        chunk.map(({ teamId, fromDate, leadId }) => ({
          teamId,
          leadId,
          leadPlannedHireId: null,
          fromDate,
        })),
      )
      .onConflictDoUpdate({
        target: [featureTeamLeads.teamId, featureTeamLeads.fromDate],
        set: {
          leadId: sql`excluded.lead_id`,
          leadPlannedHireId: sql`excluded.lead_planned_hire_id`,
        },
      });
  }
  return carriedChanges(actor, teams, carried);
}
