// SPDX-License-Identifier: Apache-2.0

// A manager's timeline: the direct reports who joined and left their team, and the members who joined
// and left feature teams they led then, as the reader sees each. Part of the data access layer.

import { inChunks, people, reportingLines } from "@fathom/db";
import {
  bySubject,
  byKey,
  inForceOn,
  seesField,
  type TimelineRecord,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { readMemberships } from "./feature-team-memberships.ts";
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

// The direct reports who joined and left each manager's team, as the reader sees them, and whether a
// planned line shows, for each of the people given who has had reports.
export async function reportsOf(
  reader: Transaction,
  actor: Actor,
  managerIds: readonly string[],
  today: string,
): Promise<Map<string, { changes: TeamChange[]; planned: boolean }>> {
  const found = new Map<string, { changes: TeamChange[]; planned: boolean }>();
  const reports = await reader
    .selectDistinct({
      id: reportingLines.personId,
      managerId: reportingLines.managerId,
    })
    .from(reportingLines)
    .where(inArray(reportingLines.managerId, [...managerIds]));
  if (reports.length === 0) return found;
  const ids = [...new Set(reports.map(({ id }) => id))];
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
  const managersOf = byKey(reports, ({ id }) => id);
  // Each manager's reports, in the order read, by name.
  const reportsBy = new Map<string, typeof named>();
  for (const report of named) {
    // Everyone named is a report read above.
    for (const { managerId } of managersOf.get(report.id) as typeof reports) {
      const manager = String(managerId);
      const theirs = reportsBy.get(manager);
      if (theirs === undefined) reportsBy.set(manager, [report]);
      else theirs.push(report);
    }
  }
  for (const [managerId, theirs] of reportsBy) {
    const each = theirs.map(({ id, name, start, end }) =>
      reportChanges(
        managerId,
        { person: { id, name }, start, end },
        // Everyone read is someone a line names as reporting.
        lines.get(id) as ReportLine[],
        { today, sees },
      ),
    );
    found.set(managerId, {
      changes: each.flatMap(({ changes }) => changes),
      planned: each.some(({ planned }) => planned),
    });
  }
  return found;
}

// The members who joined and left the feature teams each person led, on the days they led them, from
// the days the person began and stopped leading each, as the reader already sees them. Members who
// leave Fathom without leaving the team aren't listed: their end date is on their own timeline.
export async function ledTeamMembers(
  reader: Transaction,
  leadsBy: ReadonlyMap<
    string,
    readonly { fromDate: string; team: TimelineRecord; leads: boolean }[]
  >,
): Promise<Map<string, TeamChange[]>> {
  const teams = new Map(
    [...leadsBy.values()].flat().map(({ team }) => [team.id, team]),
  );
  const found = new Map<string, TeamChange[]>();
  if (teams.size === 0) return found;
  const memberships = (
    await readMemberships(reader, { teams: [...teams.keys()] })
  ).flatMap(({ personId, ...record }) =>
    personId === null ? [] : [{ ...record, personId }],
  );
  const names = new Map<string, string>();
  for (const chunk of inChunks([
    ...new Set(memberships.map(({ personId }) => personId)),
  ])) {
    for (const { id, preferredName } of await reader
      .select({ id: people.id, preferredName: people.preferredName })
      .from(people)
      .where(inArray(people.id, chunk))) {
      names.set(id, preferredName);
    }
  }
  const records = memberships
    .map((record) => ({
      ...record,
      name: String(names.get(record.personId)),
    }))
    .sort(
      (one, other) =>
        one.fromDate.localeCompare(other.fromDate) ||
        one.name.localeCompare(other.name),
    );
  // Each team's records, in the order read, by day then name.
  const placed = records.map((record, place) => ({ ...record, place }));
  const byTeam = byKey(placed, ({ teamId }) => teamId);
  for (const [leaderId, leads] of leadsBy) {
    const ledTeams = new Set(leads.map(({ team }) => team.id));
    const theirs = [...ledTeams]
      .flatMap((teamId) => byTeam.get(teamId) ?? [])
      .sort((a, b) => a.place - b.place);
    found.set(
      leaderId,
      theirs.flatMap(({ teamId, personId: id, name, member, fromDate }) => {
        const led = leads.filter(({ team }) => team.id === teamId);
        return id !== leaderId && inForceOn(led, fromDate)?.leads === true
          ? [
              {
                day: fromDate,
                // The join keeps people's records alone, never a planned hire's, which has no person.
                person: { id, name },
                part: member ? "added" : "removed",
                team: teams.get(teamId) as TimelineRecord,
              },
            ]
          : [];
      }),
    );
  }
  return found;
}
