// SPDX-License-Identifier: Apache-2.0

// Capacity's Features rows: a row for each feature and activity, with who is allocated to it month
// by month, as approved and as drafts make it, and how far they fall short of its team size or go
// over it.

import {
  type Allocations,
  byKey,
  isForecast,
  monthsBetween,
  type OrgChart,
  type Show,
  type TeamGap,
  teamGap,
  type TeamMonths,
  wholeMonth,
} from "@fathom/shared";
import { holderOf, workIdOf } from "./allocation-draft-words.ts";
import { effortShown } from "./allocated-work.tsx";
import {
  type AllocatedWork,
  allocatedWork,
  type AllocationLine,
  hoursOf,
  type LinedRow,
  type LineNaming,
  noLines,
  percentageOn,
  type Side,
  withAllocations,
} from "./allocation-rows.ts";
import { hireRows } from "./planned-hire-months.ts";
import { teamMonthRecords } from "./team-months.tsx";

export interface WorkRow extends LinedRow {
  work: AllocatedWork;
}

// The months outside a work's span, which its row shades; none for work with no span the reader is
// sent.
function outsideSpan(
  work: AllocatedWork,
  months: readonly string[],
  show: Show,
): ReadonlySet<string> {
  if (work.effort === undefined) return new Set();
  const { firstMonth, lastMonth } = effortShown(work.effort, show);
  if (firstMonth === null || lastMonth === null) return new Set();
  const span = new Set(monthsBetween(firstMonth, lastMonth));
  return new Set(months.filter((month) => !span.has(month)));
}

// Who each allocation is for, by name, as the People tab names them: a person, or a planned hire by
// its name or, with none, its position and ID.
export function holderNames(
  teamMonths: TeamMonths,
  chart: OrgChart,
): ReadonlyMap<string, string> {
  return new Map(
    teamMonthRecords(teamMonths, hireRows(chart, teamMonths.months)).map(
      (row) => [row.personId, row.name || (row.madeName ?? "")],
    ),
  );
}

// The rows: every feature and activity the allocations list, those the reader can't read left out,
// each with its lines naming whoever is allocated to it.
export function workMonthRecords({
  teamMonths,
  allocations,
  chart,
  show,
}: {
  teamMonths: TeamMonths;
  allocations: Allocations;
  chart: OrgChart;
  show: Show;
}): WorkRow[] {
  const names = holderNames(teamMonths, chart);
  const teams = new Map(teamMonths.teams.map((team) => [team.id, team]));
  const byWork = byKey(allocations.allocations, workIdOf);
  return allocatedWork(allocations)
    .filter(({ unseen }) => unseen !== true)
    .map((work) => {
      const lineOf: LineNaming = (allocation) => {
        const key = holderOf(allocation);
        const name = names.get(key) ?? "";
        return {
          key,
          name,
          tip: name,
          meaning: work.meaning,
          colour: null,
          monthHours: hoursOf(allocation),
        };
      };
      const group =
        work.teamId === undefined || work.teamId === null
          ? undefined
          : teams.get(work.teamId);
      return withAllocations<WorkRow>(
        {
          id: work.id,
          name: work.tip,
          values: {},
          links: {},
          outside: outsideSpan(work, teamMonths.months, show),
          allocated: noLines,
          work,
          ...(group === undefined ? {} : { group }),
        },
        byWork.get(work.id) ?? [],
        lineOf,
        teamMonths.months,
        show,
      );
    });
}

// The people some lines give their work in a month: their shares summed, in whole months.
export const monthPeople = (
  lines: readonly AllocationLine[],
  side: Side,
): number =>
  lines.reduce((total, line) => total + percentageOn(line, side), 0) /
  wholeMonth;

// How far a work's people in a month fall short of its team size, or go over it, with both: only
// for forecast work with a team size, in a month of its span, for a reader sent its effort.
export function monthGap(
  row: WorkRow,
  month: string,
  side: Side,
  show: Show,
): { gap: TeamGap; team: number; people: number } | undefined {
  const { work } = row;
  if (
    work.effort === undefined ||
    row.outside.has(month) ||
    !isForecast(work.meaning)
  ) {
    return undefined;
  }
  const { team } = effortShown(work.effort, show);
  if (team === null) return undefined;
  const people = monthPeople(row.allocated.get(month) ?? [], side);
  const gap = teamGap(team.people, people);
  return gap === undefined ? undefined : { gap, team: team.people, people };
}

// Who is on a team's work in a month, as the rows under it name them.
export const teamPeopleIn = (
  rows: readonly WorkRow[],
  month: string,
): ReadonlySet<string> =>
  new Set(
    rows.flatMap((row) =>
      (row.allocated.get(month) ?? [])
        .filter(({ drafted }) => drafted !== "removed")
        .map(({ key }) => key),
    ),
  );
