// SPDX-License-Identifier: Apache-2.0

// Capacity's Features rows: a row for each feature and activity, with who is allocated to it month
// by month, as approved and as drafts make it, and how far they fall short of its team size or go
// over it.

import {
  type Allocations,
  byKey,
  isForecast,
  type OrgChart,
  type Show,
  type TeamGap,
  teamGap,
  type TeamMonths,
  wholeMonth,
  type WorkEffort,
} from "@fathom/shared";
import { holderOf, workIdOf } from "./allocation-draft-words.ts";
import {
  type AllocatedWork,
  allocatedWork,
  type AllocationLine,
  hoursOf,
  type LinedRow,
  type LineNaming,
  noLines,
  type OutsideWords,
  percentageOn,
  type Side,
  totalsSide,
  withAllocations,
} from "./allocation-rows.ts";
import { noRenames, type Renamed } from "./capacity-names.ts";
import { hireRows } from "./planned-hire-months.ts";
import { type HeadedTeam, teamMonthRecords } from "./team-months.tsx";

export interface WorkRow extends LinedRow {
  work: AllocatedWork;
  // Its first and last months on the row's side, outside which its months are shaded; none for work
  // with no span the reader is sent.
  span?: { first: string; last: string } | undefined;
}

// A work's effort on a row's side: as drafts make it on a drafted row, unless only Live shows, and
// as approved on a Live row.
const effortOn = (
  effort: NonNullable<AllocatedWork["effort"]>,
  show: Show,
  side: Side,
): WorkEffort =>
  show !== "live" && side === "drafted" && effort.drafted !== undefined
    ? effort.drafted
    : effort.live;

// A work's span on a row's side, and the months outside it, which the row shades.
function spanned(
  work: AllocatedWork,
  months: readonly string[],
  show: Show,
  side: Side,
): Pick<WorkRow, "span" | "outside"> {
  const none = { span: undefined, outside: new Set<string>() };
  if (work.effort === undefined) return none;
  const { firstMonth: first, lastMonth: last } = effortOn(
    work.effort,
    show,
    side,
  );
  if (first === null || last === null) return none;
  return {
    span: { first, last },
    outside: new Set(months.filter((month) => month < first || month > last)),
  };
}

// What a month outside a work's span says: Ended after its last month, or Not started before its
// first; none for a month in its span, or for work with none.
export function outsideWork(
  { span }: WorkRow,
  month: string,
): OutsideWords | undefined {
  if (span === undefined) return undefined;
  const { first, last } = span;
  if (month < first) return { words: "Not started", month: first };
  return month > last ? { words: "Ended", month: last } : undefined;
}

// Who each allocation is for, by name, as the People tab names them: a person, or a planned hire by
// its name or, with none, its position and ID.
export function holderNames(
  teamMonths: TeamMonths,
  chart: OrgChart,
): ReadonlyMap<string, string> {
  return new Map(
    teamMonthRecords(teamMonths, hireRows(chart, teamMonths.months)).map(
      // A planned hire with no name has a made one.
      (row) => [row.personId, row.madeName ?? row.name],
    ),
  );
}

// The rows: every feature and activity the allocations list, those the reader can't read left out,
// each with its lines naming whoever is allocated to it.
export function workMonthRecords({
  teamMonths,
  allocations,
  teams: shownTeams,
  names,
  renames = noRenames,
  show,
}: {
  teamMonths: TeamMonths;
  allocations: Allocations;
  // The feature teams as the Draft view shows them.
  teams: readonly HeadedTeam[];
  // Who each allocation is for, by name, as holderNames gives them.
  names: ReadonlyMap<string, string>;
  // The drafts renaming them, which mark their names.
  renames?: ReadonlyMap<string, Renamed>;
  show: Show;
}): WorkRow[] {
  const teams = new Map(shownTeams.map((team) => [team.id, team]));
  const byWork = byKey(allocations.allocations, workIdOf);
  return allocatedWork(allocations)
    .filter(({ unseen }) => unseen !== true)
    .map((work) => {
      const lineOf: LineNaming = (allocation) => {
        const key = holderOf(allocation);
        const name = String(names.get(key));
        const rename = renames.get(key)?.rename;
        return {
          key,
          name,
          tip: name,
          ...(rename === undefined ? {} : { rename }),
          meaning: work.meaning,
          colour: null,
          monthHours: hoursOf(allocation),
        };
      };
      const group =
        work.teamId === undefined || work.teamId === null
          ? undefined
          : teams.get(work.teamId);
      const row = withAllocations<WorkRow>(
        {
          id: work.id,
          name: work.tip,
          values: {},
          links: {},
          ...spanned(work, teamMonths.months, show, "drafted"),
          allocated: noLines,
          work,
          ...(group === undefined ? {} : { group }),
        },
        // Someone outside the grid's months has no row on People either.
        (byWork.get(work.id) ?? []).filter((allocation) =>
          names.has(holderOf(allocation)),
        ),
        lineOf,
        teamMonths.months,
        show,
      );
      return row.live === undefined
        ? row
        : {
            ...row,
            live: {
              ...row.live,
              ...spanned(work, teamMonths.months, show, "live"),
            },
          };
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
  const { team } = effortOn(work.effort, show, side);
  if (team === null) return undefined;
  const people = monthPeople(row.allocated.get(month) ?? [], side);
  const gap = teamGap(team.people, people);
  return gap === undefined ? undefined : { gap, team: team.people, people };
}

// Who is on a team's work in a month, as the rows under it name them, counted on the side the
// totals count, so a heading and its team's total agree.
export const teamPeopleIn = (
  rows: readonly WorkRow[],
  month: string,
  show: Show,
): ReadonlySet<string> =>
  new Set(
    rows.flatMap((row) =>
      (row.allocated.get(month) ?? [])
        .filter((line) => percentageOn(line, totalsSide(show)) > 0)
        .map(({ key }) => key),
    ),
  );

// Whoever some row's lines name, in any month and on either side, in the order the names are given:
// the People filter's choices.
export function allocatedHolders(
  rows: readonly WorkRow[],
  names: ReadonlyMap<string, string>,
): { id: string; name: string }[] {
  const named = new Set(
    rows.flatMap((row) =>
      [row, ...(row.live === undefined ? [] : [row.live])].flatMap((one) =>
        [...one.allocated.values()].flat().map(({ key }) => key),
      ),
    ),
  );
  return [...names]
    .filter(([id]) => named.has(id))
    .map(([id, name]) => ({ id, name }));
}
