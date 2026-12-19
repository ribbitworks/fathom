// SPDX-License-Identifier: Apache-2.0

// Who is on which feature team, month by month, as allocations make it, with the month grid,
// groupings and read-only actions the allocations grid uses.

import {
  addToMonth,
  byName,
  type DraftState,
  type MonthRange,
  monthOf,
  monthsInQuarter,
  quarterStart,
  type TeamMonths,
  teamMonthsSchema,
} from "@fathom/shared";
import { VisuallyHidden } from "@mantine/core";
import { queryOptions } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getJson } from "./api.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { noDrafts } from "./drafts.ts";
import type { ValueDraft } from "./drafted-value.tsx";
import type { Renaming } from "./grid-drafts.ts";
import { cellColumn, fieldColumn } from "./grid-columns.tsx";
import {
  type CellRecord,
  type Column,
  noRecordActions,
  readOnlyTableParts,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import { formatMonth, joinsFromWords } from "./day-formats.ts";
import { rankOfNone, type RowGroup } from "./row-groups.ts";
import type { TableColumn } from "./table-view.ts";
import { exportValue, joiner } from "./exports.ts";

// What a month outside someone's employment says, to a screen reader and in a file.
const notEmployed = "Not employed";

type MonthTeam = TeamMonths["teams"][number];

// A feature team as a group's heading shows it, with the draft that marks its name, if any.
export type HeadedTeam = MonthTeam & Pick<RowGroup, "draft">;

// A row of a month grid: its name, and the months shaded, outside its time.
export interface GridRow extends CellRecord {
  name: string;
  outside: ReadonlySet<string>;
  // For a planned hire with no name: its position and ID, shown in grey in place of a name.
  madeName?: string;
  // The feature team this row is grouped under, when grouped by feature team.
  group?: HeadedTeam | undefined;
  // The draft renaming the row's person, which marks its name.
  renamed?: Renaming | undefined;
}

// A person's or planned hire's row, whose shaded months are those outside their employment.
export interface MonthRow extends GridRow {
  personId: string;
  manager: TeamMonths["people"][number]["manager"];
  plannedHire?: true;
  // For a planned hire: the month it's expected, from which it may be allocated.
  expected?: string;
}

// A person's or planned hire's row with the teams they are on each month.
export interface PersonMonths extends MonthRow {
  teamsIn: ReadonlyMap<string, HeadedTeam[]>;
}

// Labels are in a smaller font than the table, so this fits about 20 of their letters.
const monthCellChars = 15;
const nameCellChars = 12;
const monthsBack = 12;
const monthsAhead = 11;

// Whole quarters, from the one holding the month twelve months back to the one holding the month
// eleven ahead, so the grid's strip of quarters starts and ends on whole quarters.
export function gridMonthsAround(today: string): MonthRange {
  return {
    from: quarterStart(addToMonth(monthOf(today), -monthsBack)),
    to: addToMonth(
      quarterStart(addToMonth(monthOf(today), monthsAhead)),
      monthsInQuarter - 1,
    ),
  };
}

export const teamMonthsQuery = ({ from, to }: MonthRange) =>
  queryOptions({
    queryKey: ["team-months", from, to],
    queryFn: () =>
      getJson(
        `/api/feature-teams/months?from=${from}&to=${to}`,
        teamMonthsSchema,
      ),
  });

export const managerGrouping = "manager";
export const featureTeamGrouping = "feature-team";

// A manager to group by, with the draft renaming them, if any.
export interface GroupingManager {
  id: string;
  name: string;
  draft?: ValueDraft;
}

// Grouped by manager, under each manager given, by name, and then those with none.
function groupedByManager<Rec extends Pick<MonthRow, "manager">>(
  managersGiven: readonly GroupingManager[],
): RowGrouping<Rec> {
  const managers = [
    ...new Map(managersGiven.map((manager) => [manager.id, manager])).values(),
  ].sort(byName);
  const ranks = new Map(managers.map(({ id }, rank) => [id, rank]));
  const drafts = new Map(managers.map(({ id, draft }) => [id, draft]));
  return {
    key: managerGrouping,
    label: "Manager",
    holds: "names",
    of: ({ manager }) => [
      manager === null
        ? { key: "no-manager", label: "No manager", rank: rankOfNone }
        : {
            key: manager.id,
            label: manager.name,
            // Every manager of a row is given above.
            rank: ranks.get(manager.id) as number,
            draft: drafts.get(manager.id),
          },
    ],
  };
}

export function groupedByFeatureTeam<Rec extends Pick<GridRow, "group">>(
  data: { teams: readonly HeadedTeam[] },
  // What each team's heading says after its name, such as its lead.
  factsOf?: (team: HeadedTeam) => ReactNode,
): RowGrouping<Rec> {
  const ranks = new Map(
    [...data.teams].sort(byName).map(({ id }, rank) => [id, rank]),
  );
  const colours = new Map(data.teams.map(({ id, colour }) => [id, colour]));
  // Each team's facts, made once for all its rows.
  const facts = new Map<string, ReactNode>();
  const factsFor = (team: HeadedTeam, made: NonNullable<typeof factsOf>) => {
    if (!facts.has(team.id)) facts.set(team.id, made(team));
    return facts.get(team.id);
  };
  return {
    key: featureTeamGrouping,
    label: "Feature team",
    holds: "names",
    of: ({ group }) => [
      group === undefined
        ? { key: "no-team", label: "No feature team", rank: rankOfNone }
        : {
            key: group.id,
            label: group.name,
            // Every team in the data is ranked above.
            rank: ranks.get(group.id) as number,
            colour: colours.get(group.id) ?? null,
            draft: group.draft,
            ...(factsOf === undefined
              ? {}
              : { facts: factsFor(group, factsOf) }),
          },
    ],
  };
}

const madeNameOf = ({ madeName }: GridRow) => madeName ?? "";

// A row's name, or, for a planned hire with none, its position and ID.
const shownName = (record: GridRow) => record.name || madeNameOf(record);

// What a grid's rows are, and what its shaded months say.
export interface GridRows<Rec extends GridRow> {
  // The name column's heading, and a row and the rows in words, such as person and people.
  heading: string;
  one: string;
  noun: string;
  // What one row counts as, such as the person whose rows they are.
  countedAs: (record: Rec) => string;
  // What a month outside a row's time says, which shades it; none for a month in it.
  outside: (record: Rec, month: string) => OutsideMonth | undefined;
}

// What a shaded month says: first in its file's cell, to a screen reader, and in its tip.
export interface OutsideMonth {
  inFile: string;
  spoken: string;
  tip: string;
}

// A person's or planned hire's rows, shaded outside their employment.
export const peopleRows: GridRows<MonthRow> = {
  heading: "Person",
  one: "person",
  noun: "people",
  countedAs: ({ personId }) => personId,
  outside: (record, month) =>
    record.outside.has(month)
      ? {
          inFile: notEmployed,
          spoken: notEmployed,
          // Nobody is on a team outside their employment, nor a planned hire before the month it's
          // expected.
          tip:
            record.expected === undefined
              ? `${notEmployed} this month`
              : joinsFromWords(record.expected),
        }
      : undefined,
};

// The key of the filter by the choices in any month, in the address and in views.
export const anyMonthKey = "any-month";

// The table of the monthly grid: a row's name, frozen on the left, then a column for each month,
// whose cells show what the content gives, shaded outside the row's time.

export function monthGridTable<
  Rec extends GridRow & {
    live?: Rec | undefined;
    shared?: Rec | undefined;
  },
>({
  rows,
  months,
  currentMonth,
  label,
  choices,
  content,
  inFile,
  readOnly,
  groupings,
  filter,
  choiceOf = (id) => id,
}: {
  rows: GridRows<Rec>;
  months: readonly string[];
  currentMonth: string;
  label: string;
  choices: readonly { id: string; name: string; colour?: string | null }[];
  // The filter across every month, by the choices: its button, the pill's name for a choice, and
  // its words for a row with none in any month.
  filter: { button: string; label: string; none: string };
  // The choice the filter offers for each, where several are one to the reader, such as features
  // they can't read.
  choiceOf?: (id: string) => string;
  content: (record: Rec, month: string) => ReactNode;
  // A month's words in an exported file, where its choices alone would lose what the cell shows.
  inFile?: (record: Rec, month: string) => string;
  readOnly: (month: string) => boolean;
  groupings: readonly RowGrouping<Rec>[];
}): RecordTable<Rec, CellChange, CellChange> {
  const monthChoices = [
    ...new Map(
      [...choices]
        .sort(byName)
        .map(({ id, name }) => [
          choiceOf(id),
          { id: choiceOf(id), label: name, description: "", retired: false },
        ]),
    ).values(),
  ];
  const colours = new Map(
    choices.map(({ id, colour }) => [choiceOf(id), colour]),
  );
  const choiceColour = choices.some(({ colour }) => colour !== undefined)
    ? (id: string) => colours.get(id) ?? null
    : undefined;
  const monthColumns = months.map((month): Column<Rec, CellChange> => {
    const cell = cellColumn<Rec, CellChange>(month, "choice", {
      label: formatMonth(month),
      required: false,
      choices: monthChoices,
      multiple: true,
    });
    const value = (record: Rec) => [
      ...new Set((cell.value(record) as string[]).map(choiceOf)),
    ];
    const outside = (record: Rec) => rows.outside(record, month);
    return {
      ...cell,
      value,
      // A file says a month is outside the row's time, as the cell's shading does.
      inFile: (record) =>
        [
          outside(record)?.inFile ?? "",
          inFile?.(record, month) ?? exportValue({ ...cell, value }, record),
        ]
          .filter((part) => part !== "")
          .join(joiner),
      live: (draft) => [
        ...new Set((cell.live(draft) as string[]).map(choiceOf)),
      ],
      content: (record) => content(record, month),
      marksParts: true,
      semiboldParts: true,
      shaded: (record) => outside(record) !== undefined,
      tip: (record) => outside(record)?.tip,
      mark: (record) => {
        const spoken = outside(record)?.spoken;
        return (
          spoken !== undefined && <VisuallyHidden>{spoken}</VisuallyHidden>
        );
      },
      cellChars: monthCellChars,
      headingCentred: true,
      current: month === currentMonth,
      readOnly: readOnly(month),
      choiceColour,
    };
  });
  const columns = [
    {
      ...fieldColumn<Rec, CellChange>("name", "text", {
        label: rows.heading,
        required: true,
        choices: [],
        multiple: false,
      }),
      readOnly: true,
      standIn: madeNameOf,
      changedElsewhere: (record: Rec) => record.renamed,
      // As narrow as a month, so the names stay frozen beside a panel opened at the side, a long
      // name cut short as any is.
      cellChars: nameCellChars,
    },
    ...monthColumns,
  ];
  // Every month the grid holds, not only those in view, so scrolling never changes the rows.
  const inAnyMonth: TableColumn<Rec> = {
    key: anyMonthKey,
    label: filter.label,
    kind: "choice",
    choices: monthChoices,
    choiceColour,
    multiple: true,
    emptyLabel: filter.none,
    value: (record) => [
      ...new Set(
        monthColumns.flatMap((column) => column.value(record) as string[]),
      ),
    ],
  };
  return {
    ...readOnlyTableParts,
    label,
    one: rows.one,
    noun: rows.noun,
    nameOf: shownName,
    nameColumn: "name",
    countedAs: rows.countedAs,
    columnsFor: () => columns,
    liveRecords: (records) => records.map((record) => record.live ?? record),
    sharedRecords: (records) =>
      records
        .map(({ shared }) => shared)
        .filter((shared): shared is Rec => shared !== undefined),
    drafts: () => noDrafts(),
    groupings,
    oneLevel: true,
    barFilters: [{ button: filter.button, column: inAnyMonth }],
  };
}

export const peopleManagers = (data: TeamMonths) =>
  data.people.flatMap(({ manager }) => (manager === null ? [] : [manager]));

// The ways the grid's rows group: by manager, given the managers for roles that may, and by feature
// team.
export function monthGroupings<Rec extends MonthRow>(
  managers: readonly GroupingManager[] | undefined,
  data: TeamMonths,
): RowGrouping<Rec>[] {
  return [
    ...(managers === undefined ? [] : [groupedByManager<Rec>(managers)]),
    groupedByFeatureTeam<Rec>(data),
  ];
}

// The teams in any of someone's months, by name, each with the months they are on it.
export function teamsAcross(
  teamsIn: ReadonlyMap<string, readonly HeadedTeam[]>,
): { team: HeadedTeam; months: string[] }[] {
  const each = new Map<string, { team: HeadedTeam; months: string[] }>();
  for (const [month, teams] of teamsIn) {
    for (const team of teams) {
      const held = each.get(team.id) ?? { team, months: [] };
      held.months.push(month);
      each.set(team.id, held);
    }
  }
  return [...each.values()].sort((first, second) =>
    byName(first.team, second.team),
  );
}

// A mode of the grid that changes nothing never calls these.
export const readOnlyMonthActions = noRecordActions<
  MonthRow,
  CellChange,
  CellChange
>();

// The draft a row shows for the drafts changing its months: rejected while any is, so it is seen
// to, otherwise the reader's own while any holds their unpublished changes.
export function personDraft(
  drafts: readonly { state: DraftState; unpublished?: boolean | undefined }[],
): { state: DraftState; unpublished?: true } {
  return {
    state: drafts.some(({ state }) => state === "rejected")
      ? "rejected"
      : "waiting",
    ...(drafts.some(({ unpublished }) => unpublished === true)
      ? { unpublished: true }
      : {}),
  };
}

// A row for each person by name, then each planned hire given, with the teams they are on each
// month, each team as the data heads it. A planned hire's teams are those the data gives it, if any.
export function teamMonthRecords(
  data: TeamMonths,
  hires: readonly MonthRow[] = [],
): PersonMonths[] {
  const teams = new Map(data.teams.map((team) => [team.id, team]));
  // The server lists every team a person's or planned hire's months name.
  const teamsOf = (teamIds: readonly string[]) =>
    teamIds.map((teamId) => teams.get(teamId) as HeadedTeam).sort(byName);
  const people = [...data.people].sort((first, second) =>
    byName({ name: first.preferredName }, { name: second.preferredName }),
  );
  const hireMonths = new Map((data.hires ?? []).map((hire) => [hire.id, hire]));
  const members: { row: MonthRow; teams: Record<string, string[]> }[] = [
    ...people.map((person) => ({
      row: {
        id: person.id,
        personId: person.id,
        name: person.preferredName,
        manager: person.manager,
        values: {},
        links: {},
        outside: new Set(person.outside),
      },
      teams: person.teams,
    })),
    ...hires.map((row) => ({
      row,
      teams: hireMonths.get(row.personId)?.teams ?? {},
    })),
  ];
  return members.map(({ row, teams: monthTeams }) => ({
    ...row,
    values: monthTeams,
    teamsIn: new Map(
      Object.entries(monthTeams).map(([month, teamIds]) => [
        month,
        teamsOf(teamIds),
      ]),
    ),
  }));
}
