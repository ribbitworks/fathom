// SPDX-License-Identifier: Apache-2.0

// A manager's timeline: the direct reports who joined and left their team, and the members who joined
// and left feature teams they led then, as the reader sees each. Part of the data access layer.

import { featureTeamMemberships, people, reportingLines } from "@fathom/db";
import {
  bySubject,
  inForceOn,
  seesField,
  type TimelineRecord,
} from "@fathom/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { lineSeen, plansLine } from "./planned-lines.ts";

// Someone joining or leaving a manager's team, or a feature team the person led then, on a day.
export interface TeamChange {
  day: string;
  person: TimelineRecord;
  part: "added" | "removed";
  team?: TimelineRecord;
}

interface ReportLine {
  fromDate: string;
  managerId: string | null;
}

// When a report joined and left a manager's team, as the reader sees it: from a line naming the
// manager, lines in a row naming them being one stay, until the next line naming another or the
// report's end date, whichever is first; a line starting after the end date never takes effect.
// Joining shows when its line is seen, and leaving when the line joined and the one leaving to are,
// so neither tells of a line the reader doesn't see. Also whether a planned line shows.
export function reportChanges(
  managerId: string,
  report: { person: TimelineRecord; start: string | null; end: string | null },
  lines: readonly ReportLine[],
  { today, sees }: { today: string; sees: { past: boolean; later: boolean } },
): { changes: TeamChange[]; planned: boolean } {
  const { person, start, end } = report;
  const when = { today, start };
  const seen = (line: ReportLine) => lineSeen(line.fromDate, when, sees);
  const inEffect = lines.filter(
    ({ fromDate }) => end === null || fromDate <= end,
  );
  const changes: TeamChange[] = [];
  let planned = false;
  const shown = (
    day: string,
    part: TeamChange["part"],
    ...by: ReportLine[]
  ) => {
    if (!by.every(seen)) return;
    planned ||= by.some(({ fromDate }) =>
      plansLine({ managerFrom: fromDate, startDate: start }, today),
    );
    changes.push({ day, person, part });
  };
  inEffect.forEach((line, place) => {
    if (
      line.managerId !== managerId ||
      inEffect[place - 1]?.managerId === managerId
    ) {
      return;
    }
    shown(line.fromDate, "added", line);
    const next = inEffect
      .slice(place + 1)
      .find((other) => other.managerId !== managerId);
    if (next !== undefined) shown(next.fromDate, "removed", line, next);
    else if (end !== null) shown(end, "removed", line);
  });
  return { changes, planned };
}

// The direct reports who joined and left a manager's team, as the reader sees them, and whether a
// planned line shows.
export async function reportsOf(
  reader: Transaction,
  actor: Actor,
  managerId: string,
  today: string,
): Promise<{ changes: TeamChange[]; planned: boolean }> {
  const reports = await reader
    .selectDistinct({ id: reportingLines.personId })
    .from(reportingLines)
    .where(eq(reportingLines.managerId, managerId));
  if (reports.length === 0) return { changes: [], planned: false };
  const ids = reports.map(({ id }) => id);
  const lines = bySubject(
    await reader
      .select({
        personId: reportingLines.personId,
        managerId: reportingLines.managerId,
        fromDate: reportingLines.fromDate,
      })
      .from(reportingLines)
      .where(inArray(reportingLines.personId, ids))
      .orderBy(reportingLines.fromDate),
    ({ personId }) => personId,
  );
  const named = await reader
    .select({
      id: people.id,
      name: people.preferredName,
      start: people.startDate,
      end: people.endDate,
    })
    .from(people)
    .where(inArray(people.id, ids))
    .orderBy(people.preferredName, people.id);
  const sees = {
    past: seesField(actor, "managerHistory"),
    later: seesField(actor, "futureReorganizations"),
  };
  const each = named.map(({ id, name, start, end }) =>
    reportChanges(
      managerId,
      { person: { id, name }, start, end },
      // Everyone read is someone a line names as reporting.
      lines.get(id) as ReportLine[],
      { today, sees },
    ),
  );
  return {
    changes: each.flatMap(({ changes }) => changes),
    planned: each.some(({ planned }) => planned),
  };
}

// The members who joined and left the feature teams a person led, on the days they led them, from
// the days the person began and stopped leading each, as the reader already sees them. Members who
// leave Fathom without leaving the team aren't listed: their end date is on their own timeline.
export async function ledTeamMembers(
  reader: Transaction,
  personId: string,
  leads: readonly { fromDate: string; team: TimelineRecord; leads: boolean }[],
): Promise<TeamChange[]> {
  const teams = new Map(leads.map(({ team }) => [team.id, team]));
  if (teams.size === 0) return [];
  const records = await reader
    .select({
      teamId: featureTeamMemberships.teamId,
      personId: featureTeamMemberships.personId,
      name: people.preferredName,
      member: featureTeamMemberships.member,
      fromDate: featureTeamMemberships.fromDate,
    })
    .from(featureTeamMemberships)
    .innerJoin(people, eq(people.id, featureTeamMemberships.personId))
    .where(
      and(
        inArray(featureTeamMemberships.teamId, [...teams.keys()]),
        ne(featureTeamMemberships.personId, personId),
      ),
    )
    .orderBy(featureTeamMemberships.fromDate, people.preferredName);
  return records.flatMap(({ teamId, personId: id, name, member, fromDate }) => {
    const led = leads.filter(({ team }) => team.id === teamId);
    return inForceOn(led, fromDate)?.leads === true
      ? [
          {
            day: fromDate,
            // The join keeps people's records alone, never a planned hire's, which has no person.
            person: { id: id as string, name },
            part: member ? "added" : "removed",
            team: teams.get(teamId) as TimelineRecord,
          },
        ]
      : [];
  });
}
