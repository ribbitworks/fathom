// SPDX-License-Identifier: Apache-2.0

// Who is on which feature team, month by month, as a table of records, with the groupings and
// read-only actions it shares with the allocations grid.

import {
  addToMonth,
  byName,
  dayReadingMonth,
  mayDateChange,
  type MemberTeamsChange,
  type MonthRange,
  monthOf,
  monthsInQuarter,
  quarterStart,
  type Show,
  type TeamMonths,
  teamMonthsSchema,
  sameItems,
} from "@fathom/shared";
import { VisuallyHidden } from "@mantine/core";
import { queryOptions } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getJson } from "./api.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { editedDraft, lastMaker, noDrafts } from "./drafts.ts";
import { cellColumn, fieldColumn } from "./grid-columns.tsx";
import {
  type CellRecord,
  type Column,
  noRecordActions,
  readOnlyTableParts,
  type RecordActions,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import { changeMemberTeams, featureTeamsQuery } from "./feature-teams.ts";
import { changeSetOf, useSaving } from "./saving.ts";
import { formatMonth } from "./day-formats.ts";
import { groupedRowId, rankOfNone } from "./row-groups.ts";
import { type DraftLike, takenBackIn } from "./draft-marks.ts";
import { type DraftedLabel, TeamLabels } from "./team-labels.tsx";
import type { TableColumn } from "./table-view.ts";
import { sharedBeside } from "./grid-drafts.ts";
import { asPublishedDraft } from "./published-drafts.ts";
import { exportValue, joiner } from "./exports.ts";

// What a month outside someone's employment says, to a screen reader and in a file.
const notEmployed = "Not employed";

type MonthTeam = TeamMonths["teams"][number];
type TeamDraft = NonNullable<TeamMonths["drafts"]>[number];
type Drafted = NonNullable<TeamMonths["people"][number]["drafted"]>;

// Someone's teams by month, as approved, and as drafts change them.
interface MemberMonths {
  teams: Record<string, string[]>;
  drafted?: Drafted | undefined;
}

export type MonthLabel = MonthTeam & {
  drafted?: DraftedLabel;
  draftedBy?: DraftLike;
  live?: boolean;
};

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
  // For a planned hire: the month it's expected, from which it may join teams.
  expected?: string;
}

export interface PersonMonths extends MonthRow {
  teamsIn: ReadonlyMap<string, MonthLabel[]>;
  // The person as approved, when a draft changes their months.
  live?: PersonMonths | undefined;
  // The person as everyone else sees them, where the user's private change stands over a published
  // team draft changing their months: as the published drafts make them.
  shared?: PersonMonths | undefined;
}

type Table = RecordTable<PersonMonths, CellChange, CellChange>;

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

// With drafts applied, a team a draft takes someone off is gone, rather than struck through.
const labelsShown = (labels: readonly MonthLabel[], show: Show) =>
  show === "drafts"
    ? labels.filter(({ drafted }) => drafted !== "removed")
    : labels;

// Who may change a month's teams: those who may propose team changes, the current month and later,
// and earlier months too for those who may change Personal details.
export interface TeamMonthEdits {
  today: string;
  changesDates: boolean;
}

const editableMonth = (
  month: string,
  { today, changesDates }: TeamMonthEdits,
) => mayDateChange(changesDates, dayReadingMonth(month, today), today);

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
      // Nobody joins or leaves a team outside their employment, nor a planned hire before the month
      // it's expected, so the server would refuse a change there.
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

export function teamMonthsTable(
  data: TeamMonths,
  show: Show,
  edits: TeamMonthEdits,
  // The managers to group by, for roles that may group by manager.
  managers: readonly { id: string; name: string }[] | undefined,
): Table {
  return monthGridTable<PersonMonths>({
    months: data.months,
    currentMonth: monthOf(edits.today),
    label: "Feature teams by month",
    choices: data.teams,
    content: (person, month) => (
      <TeamLabels teams={labelsShown(person.teamsIn.get(month) ?? [], show)} />
    ),
    readOnly: (month) => !editableMonth(month, edits),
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

// A month's teams as a cell changes them: the teams added and removed, from the day the month is
// read as of; undefined when the cell changes nothing.
export function monthChange(
  record: PersonMonths,
  change: CellChange,
  today: string,
): { month: string; request: MemberTeamsChange } | undefined {
  const [entry] = Object.entries(change.values ?? {});
  if (entry === undefined) return undefined;
  const [month, chosen] = entry;
  const was = new Map(Object.entries(record.values)).get(month) ?? [];
  const add = chosen.filter((id) => !was.includes(id));
  const remove = was.filter((id) => !chosen.includes(id));
  if (add.length === 0 && remove.length === 0) return undefined;
  const from = dayReadingMonth(month, today);
  return {
    month,
    request: { add, remove, ...(from === today ? {} : { from }) },
  };
}

// The months as a change of someone's teams from a month makes them, shown at once while it saves:
// the teams added and removed in that month and every later one, as the person's or planned hire's
// own draft.
export function withMonthChange(
  data: TeamMonths,
  memberId: string,
  month: string,
  { add, remove }: MemberTeamsChange,
): TeamMonths {
  const changed = [...add, ...remove];
  const knownDrafts = new Set(data.drafts.map(({ teamId }) => teamId));
  const changedMember = <Member extends { id: string } & MemberMonths>(
    member: Member,
  ): Member => {
    if (member.id !== memberId) return member;
    const teams = new Map(Object.entries(member.drafted?.teams ?? {}));
    const approved = new Map(Object.entries(member.teams));
    for (const later of data.months.filter((one) => one >= month)) {
      const before = teams.get(later) ?? approved.get(later) ?? [];
      teams.set(
        later,
        [...before.filter((id) => !changed.includes(id)), ...add].sort(),
      );
    }
    return {
      ...member,
      drafted: {
        teams: Object.fromEntries(teams),
        by: [...new Set([...(member.drafted?.by ?? []), ...changed])],
      },
    };
  };
  const hires = data.hires ?? [];
  // Someone neither listed is a planned hire on no team yet, whose months the data doesn't hold.
  const listed = [...data.people, ...hires].some(({ id }) => id === memberId);
  return {
    ...data,
    people: data.people.map(changedMember),
    ...(listed && data.hires === undefined
      ? {}
      : {
          hires: (listed ? hires : [...hires, { id: memberId, teams: {} }]).map(
            changedMember,
          ),
        }),
    drafts: [
      ...data.drafts.map((draft) =>
        changed.includes(draft.teamId)
          ? { ...draft, ...editedDraft(draft) }
          : draft,
      ),
      ...changed
        .filter((teamId) => !knownDrafts.has(teamId))
        .map((teamId) => ({
          teamId,
          action: "changed" as const,
          ...editedDraft(undefined),
          madeBy: null,
          madeAt: null,
        })),
    ],
  };
}

// A mode of the grid that changes nothing never calls these.
export const readOnlyMonthActions = noRecordActions<
  MonthRow,
  CellChange,
  CellChange
>();

// Changing a month's teams, shown at once and saved as the team drafts, which can be undone; the
// table changes nothing else.
export function useTeamMonthActions(
  range: MonthRange,
  today: string,
  // While another of the page's dialogs is open, which Cmd+Z leaves alone.
  blocked: boolean,
): RecordActions<PersonMonths, CellChange, CellChange> {
  const { queryKey } = teamMonthsQuery(range);
  const { save, undoable } = useSaving<TeamMonths>({
    queryKey,
    refreshes: [featureTeamsQuery.queryKey],
    removed:
      "Someone else has removed this. The feature assignments have been refreshed.",
    blocked,
  });
  return {
    ...noRecordActions<PersonMonths, CellChange, CellChange>(),
    update: (record, change) => {
      const changing = monthChange(record, change, today);
      if (changing === undefined) return;
      const { month, request } = changing;
      save({
        next: (data) => withMonthChange(data, record.personId, month, request),
        // Capacity's months are read again, as the teams' rows aren't its own.
        save: () => changeSetOf(changeMemberTeams(record.personId, request)),
        failure: `Fathom could not change the feature teams of ${shownName(record)}.`,
        onSaved: undoable,
      });
    },
  };
}

// The draft a person's row shows for the drafts changing their months: rejected while any is,
// so it is seen to, otherwise the reader's own while any holds their unpublished changes.
export function personDraft(
  drafts: readonly Pick<TeamDraft, "state" | "unpublished">[],
): Pick<TeamDraft, "state" | "unpublished"> {
  return {
    state: drafts.some(({ state }) => state === "rejected")
      ? "rejected"
      : "waiting",
    ...(drafts.some(({ unpublished }) => unpublished === true)
      ? { unpublished: true }
      : {}),
  };
}

// A month's teams as a draft makes them, with those it adds and those it takes away marked, each
// by the draft that marks it.
function draftedLabels(
  live: readonly MonthTeam[],
  drafted: readonly MonthTeam[],
  draftOfLabel: (teamId: string, change: DraftedLabel) => DraftLike,
): MonthLabel[] {
  const liveIds = new Set(live.map(({ id }) => id));
  const draftedIds = new Set(drafted.map(({ id }) => id));
  return [
    ...drafted.map((team): MonthLabel =>
      liveIds.has(team.id)
        ? team
        : {
            ...team,
            drafted: "added",
            draftedBy: draftOfLabel(team.id, "added"),
          },
    ),
    ...live
      .filter(({ id }) => !draftedIds.has(id))
      .map((team): MonthLabel => ({
        ...team,
        drafted: "removed",
        draftedBy: draftOfLabel(team.id, "removed"),
      })),
  ].sort(byName);
}

// Drafted months' teams in one order, to tell whether two hold the same teams in the same months.
const monthTeamsKey = (teams: Drafted["teams"]) =>
  Object.entries(teams)
    .map(([month, teamIds]) => `${month}:${[...teamIds].sort().join()}`)
    .sort()
    .join(";");

const sameMonthTeams = (first: Drafted["teams"], second: Drafted["teams"]) =>
  monthTeamsKey(first) === monthTeamsKey(second);

// A team draft as the published one the user's private change stands over, where it is one.
const publishedOf = (draft: TeamDraft): TeamDraft =>
  draft.shared === undefined ? draft : asPublishedDraft(draft, draft.shared);

// A person's row as drafts change their months, with the teams added and taken away marked, and
// the person as approved kept for the Live row. Under a private change over a published draft, the
// row as that draft makes it is given too: a team the private change leaves as it has it keeps its
// mark.
function draftOf(
  live: PersonMonths,
  drafted: Pick<Drafted, "teams" | "by">,
  teamsOf: (teamIds: readonly string[]) => MonthTeam[],
  drafts: ReadonlyMap<string, TeamDraft>,
  published?: PersonMonths,
): PersonMonths {
  const draftedMonths = Object.entries(drafted.teams);
  const teamDrafts = drafted.by.map((teamId) => teamDraftOf(drafts, teamId));
  const draft = personDraft(teamDrafts);
  const labelDraft =
    (month: string) => (teamId: string, change: DraftedLabel) =>
      published?.teamsIn
        .get(month)
        ?.find(({ id, drafted: was }) => id === teamId && was === change)
        ?.draftedBy ?? draft;
  return {
    ...live,
    values: { ...live.values, ...drafted.teams },
    teamsIn: new Map([
      ...live.teamsIn,
      ...draftedMonths.map(([month, teamIds]): [string, MonthLabel[]] => [
        month,
        draftedLabels(
          live.teamsIn.get(month) ?? [],
          teamsOf(teamIds),
          labelDraft(month),
        ),
      ]),
    ]),
    draft: {
      action: "changed",
      changed: draftedMonths.map(([month]) => month),
      live: { values: live.values, links: {} },
      ...draft,
      ...lastMaker(teamDrafts),
      ...sharedBeside(published?.draft, {
        values: published?.values,
        links: {},
      }),
    },
    live: withLiveMarks(live, new Map(draftedMonths), draft),
    ...(published === undefined ? {} : { shared: published }),
  };
}

// The person as approved, for the Live row and live only, with each team a draft takes away from a
// month marked as live with that draft.
function withLiveMarks(
  live: PersonMonths,
  draftedTeamsIn: ReadonlyMap<string, readonly string[]>,
  draft: DraftLike,
): PersonMonths {
  return {
    ...live,
    teamsIn: new Map(
      [...live.teamsIn].map(([month, labels]): [string, MonthLabel[]] => {
        const draftedIds = draftedTeamsIn.get(month);
        return [
          month,
          draftedIds === undefined
            ? labels
            : labels.map((label) =>
                draftedIds.includes(label.id)
                  ? label
                  : {
                      ...label,
                      drafted: "removed",
                      draftedBy: draft,
                      live: true,
                    },
              ),
        ];
      }),
    ),
  };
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

// Someone's drafted months as the Draft view applies the team drafts changing them: a team whose
// draft isn't applied keeps them as approved. None once no month differs from approved.
function draftsApplied(
  drafted: Drafted,
  approved: Drafted["teams"],
  drafts: ReadonlyMap<string, TeamDraft>,
  show: Show,
): Drafted | undefined {
  const takenBack = new Set(
    drafted.by.filter((teamId) =>
      takenBackIn(teamDraftOf(drafts, teamId), show),
    ),
  );
  if (takenBack.size === 0) return drafted;
  const approvedIn = new Map(Object.entries(approved));
  const teams = Object.entries(drafted.teams).flatMap(([month, teamIds]) => {
    const was = approvedIn.get(month) ?? [];
    const now = [
      ...teamIds.filter((teamId) => !takenBack.has(teamId)),
      ...was.filter((teamId) => takenBack.has(teamId)),
    ];
    return sameItems(now, was) ? [] : [[month, now] as const];
  });
  return teams.length === 0
    ? undefined
    : {
        teams: Object.fromEntries(teams),
        by: drafted.by.filter((teamId) => !takenBack.has(teamId)),
      };
}

// The server lists each team draft a person's drafted months name.
const teamDraftOf = (drafts: ReadonlyMap<string, TeamDraft>, teamId: string) =>
  drafts.get(teamId) as TeamDraft;

// A row for each person by name, then each planned hire given, or, grouped by feature team, one
// under each team they were on in the months shown, as the Draft menu shows them, and one under none
// for those on no team. A planned hire's teams are those the data gives it, if any.
export function teamMonthRecords(
  data: TeamMonths,
  grouping: string | undefined,
  show: Show,
  hires: readonly MonthRow[] = [],
): PersonMonths[] {
  const teams = new Map(data.teams.map((team) => [team.id, team]));
  const drafts = new Map(data.drafts.map((draft) => [draft.teamId, draft]));
  const publishedDrafts = new Map(
    data.drafts.map((draft) => [draft.teamId, publishedOf(draft)]),
  );
  // The server lists every team a person's or planned hire's months name.
  const teamsOf = (teamIds: readonly string[]) =>
    teamIds.map((teamId) => teams.get(teamId) as MonthTeam).sort(byName);
  const people = [...data.people].sort((first, second) =>
    byName({ name: first.preferredName }, { name: second.preferredName }),
  );
  const hireMonths = new Map((data.hires ?? []).map((hire) => [hire.id, hire]));
  const members: { row: MonthRow; months: MemberMonths }[] = [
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
      months: person,
    })),
    ...hires.map((row) => ({
      row,
      months: hireMonths.get(row.personId) ?? { teams: {} },
    })),
  ];
  return members.flatMap(({ row, months }) => {
    const live: PersonMonths = {
      ...row,
      values: months.teams,
      teamsIn: new Map(
        Object.entries(months.teams).map(([month, teamIds]) => [
          month,
          teamsOf(teamIds),
        ]),
      ),
    };
    const drafted =
      months.drafted &&
      draftsApplied(months.drafted, months.teams, drafts, show);
    const sharedMonths = months.drafted?.shared;
    const recordOf = (): PersonMonths => {
      if (drafted === undefined) return live;
      if (sharedMonths === undefined)
        return draftOf(live, drafted, teamsOf, drafts);
      const shared = draftOf(live, sharedMonths, teamsOf, publishedDrafts);
      // A private row that changes nothing here would only repeat the published draft's.
      return sameMonthTeams(drafted.teams, sharedMonths.teams)
        ? shared
        : draftOf(live, drafted, teamsOf, drafts, shared);
    };
    const record = recordOf();
    if (grouping !== featureTeamGrouping) return [record];
    const teamsInAnyMonth = teamsAcross(
      new Map(
        [...(show === "live" ? live : record).teamsIn].map(
          ([month, labels]) => [month, labelsShown(labels, show)],
        ),
      ),
    );
    return teamsInAnyMonth.length === 0
      ? [record]
      : teamsInAnyMonth.map(({ team: group }) => {
          const id = groupedRowId(group.id, row.personId);
          return {
            ...record,
            id,
            group,
            ...(record.live === undefined
              ? {}
              : { live: { ...record.live, id, group } }),
            ...(record.shared === undefined
              ? {}
              : { shared: { ...record.shared, id, group } }),
          };
        });
  });
}
