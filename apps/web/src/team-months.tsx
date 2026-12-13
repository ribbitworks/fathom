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
import { cellColumn, fieldColumn } from "./grid-columns.tsx";
import {
  type CellRecord,
  type Column,
  noRecordActions,
  readOnlyTableParts,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import { formatMonth } from "./day-formats.ts";
import { groupedRowId, rankOfNone } from "./row-groups.ts";
import { TeamLabels } from "./team-labels.tsx";
import type { TableColumn } from "./table-view.ts";
import { exportValue, joiner } from "./exports.ts";

// What a month outside someone's employment says, to a screen reader and in a file.
const notEmployed = "Not employed";

type MonthTeam = TeamMonths["teams"][number];

// A row of the monthly grid, in either mode.
export interface MonthRow extends CellRecord {
  personId: string;
  name: string;
  manager: TeamMonths["people"][number]["manager"];
  // The feature team this row is grouped under, when grouped by feature team.
  group?: MonthTeam | undefined;
  outside: ReadonlySet<string>;
  // For a planned hire with no name: its position and ID, shown in grey in place of a name.
  madeName?: string;
  plannedHire?: true;
  // For a planned hire: the month it's expected, from which it may be allocated.
  expected?: string;
}

// A person's or planned hire's row with the teams they are on each month.
export interface PersonMonths extends MonthRow {
  teamsIn: ReadonlyMap<string, MonthTeam[]>;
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

// Grouped by manager, under each manager given, by name, and then those with none.
function groupedByManager<Rec extends Pick<MonthRow, "manager">>(
  managersGiven: readonly { id: string; name: string }[],
): RowGrouping<Rec> {
  const managers = [
    ...new Map(managersGiven.map((manager) => [manager.id, manager])).values(),
  ].sort(byName);
  const ranks = new Map(managers.map(({ id }, rank) => [id, rank]));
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
          },
    ],
  };
}

function groupedByFeatureTeam<Rec extends Pick<MonthRow, "group">>(
  data: TeamMonths,
): RowGrouping<Rec> {
  const ranks = new Map(
    [...data.teams].sort(byName).map(({ id }, rank) => [id, rank]),
  );
  const colours = new Map(data.teams.map(({ id, colour }) => [id, colour]));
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
          },
    ],
  };
}

const madeNameOf = ({ madeName }: MonthRow) => madeName ?? "";

// A row's name, or, for a planned hire with none, its position and ID.
const shownName = (record: MonthRow) => record.name || madeNameOf(record);

// The key of the filter by the choices in any month, in the address and in views.
export const anyMonthKey = "any-month";

// The table of the monthly grid: a row's name, frozen on the left, then a column for each month,
// whose cells show what the content gives, shaded outside someone's employment.

export function monthGridTable<
  Rec extends MonthRow & {
    live?: Rec | undefined;
    shared?: Rec | undefined;
  },
>({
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
    return {
      ...cell,
      value,
      // A file says when someone wasn't employed, as the cell's shading does.
      inFile: (record) =>
        [
          ...(record.outside.has(month) ? [notEmployed] : []),
          inFile?.(record, month) ?? exportValue({ ...cell, value }, record),
        ]
          .filter((part) => part !== "")
          .join(joiner),
      live: (draft) => [
        ...new Set((cell.live(draft) as string[]).map(choiceOf)),
      ],
      content: (record) => content(record, month),
      marksParts: true,
      shaded: (record) => record.outside.has(month),
      mark: (record) =>
        record.outside.has(month) ? (
          <VisuallyHidden>{notEmployed}</VisuallyHidden>
        ) : undefined,
      cellChars: monthCellChars,
      headingCentred: true,
      current: month === currentMonth,
      readOnly: readOnly(month),
      // Nobody is on a team outside their employment, nor a planned hire before the month it's
      // expected, so those months say why.
      readOnlyIn: (record) => {
        if (!record.outside.has(month)) return undefined;
        return record.expected === undefined
          ? `${notEmployed} this month`
          : `Can't join before ${formatMonth(record.expected)}`;
      },
      choiceColour,
    };
  });
  const columns = [
    {
      ...fieldColumn<Rec, CellChange>("name", "text", {
        label: "Person",
        required: true,
        choices: [],
        multiple: false,
      }),
      readOnly: true,
      standIn: madeNameOf,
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
    one: "person",
    noun: "people",
    nameOf: shownName,
    nameColumn: "name",
    countedAs: ({ personId }) => personId,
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

// The Feature teams tab's table: each person's teams by month, worked out from their allocations,
// so no cell is changed here.
export function teamMonthsTable(
  data: TeamMonths,
  today: string,
  // The managers to group by, for roles that may group by manager.
  managers: readonly { id: string; name: string }[] | undefined,
): RecordTable<PersonMonths, CellChange, CellChange> {
  return monthGridTable<PersonMonths>({
    months: data.months,
    currentMonth: monthOf(today),
    label: "Feature teams by month",
    choices: data.teams,
    content: (person, month) => (
      <TeamLabels teams={person.teamsIn.get(month) ?? []} />
    ),
    readOnly: () => true,
    groupings: monthGroupings(managers, data),
    filter: {
      button: "Feature teams",
      label: "Feature team",
      none: "No feature team",
    },
  });
}

export const peopleManagers = (data: TeamMonths) =>
  data.people.flatMap(({ manager }) => (manager === null ? [] : [manager]));

// The ways the grid's rows group: by manager, given the managers for roles that may, and by feature
// team.
export function monthGroupings<Rec extends MonthRow>(
  managers: readonly { id: string; name: string }[] | undefined,
  data: TeamMonths,
): RowGrouping<Rec>[] {
  return [
    ...(managers === undefined ? [] : [groupedByManager<Rec>(managers)]),
    groupedByFeatureTeam<Rec>(data),
  ];
}

// The teams in any of someone's months, by name, each with the months they are on it.
export function teamsAcross(
  teamsIn: ReadonlyMap<string, readonly MonthTeam[]>,
): { team: MonthTeam; months: string[] }[] {
  const each = new Map<string, { team: MonthTeam; months: string[] }>();
  for (const [month, teams] of teamsIn) {
    for (const team of teams) {
      const { id, name, colour } = team;
      const held = each.get(id) ?? { team: { id, name, colour }, months: [] };
      held.months.push(month);
      each.set(id, held);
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
// month. A planned hire's teams are those the data gives it, if any.
export function teamMonthRecords(
  data: TeamMonths,
  hires: readonly MonthRow[] = [],
): PersonMonths[] {
  const teams = new Map(data.teams.map((team) => [team.id, team]));
  // The server lists every team a person's or planned hire's months name.
  const teamsOf = (teamIds: readonly string[]) =>
    teamIds.map((teamId) => teams.get(teamId) as MonthTeam).sort(byName);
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

// The rows of the Feature teams tab: one for each person and planned hire, or, grouped by feature
// team, one under each team they were on in the months shown, and one under none for those on no
// team.
export function groupedTeamMonthRecords(
  data: TeamMonths,
  grouping: string | undefined,
  hires: readonly MonthRow[] = [],
): PersonMonths[] {
  return teamMonthRecords(data, hires).flatMap((record) => {
    if (grouping !== featureTeamGrouping) return [record];
    const teams = teamsAcross(record.teamsIn);
    return teams.length === 0
      ? [record]
      : teams.map(({ team: group }) => ({
          ...record,
          id: groupedRowId(group.id, record.personId),
          group,
        }));
  });
}
