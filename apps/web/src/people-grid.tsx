// SPDX-License-Identifier: Apache-2.0

// The People table: the shared table with what is particular to people and planned hires.

import { useMemo } from "react";
import { FillHireButton } from "./row-controls.tsx";
import { fillHireChars } from "./theme.ts";
import type {
  Choice,
  DataClasses,
  EffortConversions,
  Field,
  List,
  PaletteColour,
  Person,
  TableKeys,
} from "@fathom/shared";
import {
  classifiedFieldNames,
  builtInColumnNames,
  builtInColumnTiers,
  builtInFieldNames,
  defaultClasses,
  personLengths,
  removedWhenApplied,
} from "@fathom/shared";
import { addedColumn, noLongerOffered } from "./added-columns.ts";
import { cellKinds } from "./cell-kinds.tsx";
import { linkablePeople } from "./linkable-records.ts";
import { personDraftFields } from "./draft-details.tsx";
import {
  FactBox,
  draftMarkChars,
  factBoxChars,
  leftWarning,
} from "./status-mark.tsx";
import {
  ComingManager,
  comingChars,
  comingKeys,
  comingWidestChars,
  liveWithComing,
} from "./coming-manager.tsx";
import { canFill } from "./hire-fill.ts";
import { noDrafts } from "./drafts.ts";
import { choice, offered } from "./lists.ts";
import { fieldColumn, inOrder } from "./grid-columns.tsx";
import { isPending } from "./grid-drafts.ts";
import { shownSchema } from "./live-records.ts";
import { RecordGrid } from "./record-grid.tsx";
import type {
  Column as RecordColumn,
  RecordActions,
  RecordGridProps,
  RecordTable,
  RowGrouping,
} from "./record-table.ts";
import { byChoice, holdsChoices } from "./choice-grouping.ts";
import {
  aboutPerson,
  isHire,
  personKeyOf,
  peopleAndHires,
  peopleAndHiresInGroup,
  positionLabel,
  type RowChange,
  rowName,
  type RowRequest,
  reportingWords,
  personKind,
  hireKind,
  type DetailKey,
  startOf,
} from "./people-rows.ts";
import type { CellValue } from "./table-view.ts";
import { useSteadyGiven, useSteadyValue } from "./steady.ts";
import { today } from "./today.ts";
import { type ChangesFrom, managerChangesFrom } from "./person-change.ts";
import { managersNamed, livePeople } from "./people-live.ts";
import {
  recordProblem,
  kindOfState,
  requestFromChanges,
  kindOfMeaning,
} from "./people-requests.ts";

export type PeopleActions = RecordActions<Person, RowChange, RowRequest>;

export type Column = RecordColumn<Person, RowChange>;

// What a planned hire has but a person does not, and the other way round.
const hiresOnly = (kind: string) => kind === hireKind;
const peopleOnly = (kind: string) => kind !== hireKind;

const collator = new Intl.Collator(undefined, { sensitivity: "base" });

// Whether someone is marked as a manager live, whatever their draft makes them.
const markedLive = (person: Person) =>
  person.draft?.changed.includes("isManager") === true
    ? person.draft.live.isManager === true
    : person.isManager === true;

// Whether someone, or a planned hire, may be given as a manager: live and marked as a manager live,
// so neither drafted to be added nor removed, unless the removal was rejected, nor still being
// added, and not gone by today, as far as the reader sees their end date. Fathom checks the rest,
// such as loops.
const mayManage = (person: Person, today: string) =>
  !removedWhenApplied(person) &&
  person.draft?.action !== "created" &&
  !isPending(person) &&
  markedLive(person) &&
  (person.endDate == null || person.endDate >= today);

export const byLabel = (choices: Choice[]) =>
  choices.sort((a, b) => collator.compare(a.label, b.label));

// The people and planned hires a row may report to, by name, each described by their position and
// the team they are on or whom they report to, so two with the same name are told apart, and, no
// longer offered, those who have gone, or are no longer marked as managers, while someone still
// reports to them.
function managerChoices(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): Choice[] {
  const named = managersNamed(people);
  const shown = new Set(people.map(({ id }) => id));
  const about = ({ positionId, manager, team }: Person) =>
    aboutPerson(
      positionLabel(lists, positionId),
      // A team not sent to this reader is left out rather than taken for a team with no name.
      manager && team !== undefined
        ? reportingWords(team, manager.preferredName)
        : undefined,
    );
  return byLabel([
    ...people.flatMap((person) => {
      const manages = mayManage(person, today);
      return manages || named.has(person.id)
        ? [
            {
              ...choice(person.id, rowName(person, lists), !manages),
              description: about(person),
            },
          ]
        : [];
    }),
    ...[...named]
      .filter(([id]) => !shown.has(id))
      .map(([id, name]) => choice(id, name, true)),
  ]);
}

// Each team someone is on, known by its manager, named as the server names it for the people on
// it: by its name, or by its manager's name while it has none. A team only a draft's live line
// names, with nobody on it now, is named by its manager as shown.
function teamChoices(people: readonly Person[]): Choice[] {
  const named = managersNamed(people);
  const teamOf = new Map<string, string | null>();
  for (const { manager, team } of people) {
    if (manager && team !== undefined) teamOf.set(manager.id, team);
  }
  const byId = new Map(people.map((person) => [person.id, person]));
  return byLabel(
    [...named].map(([id, name]) => {
      const manager = byId.get(id);
      const label = teamOf.has(id)
        ? (teamOf.get(id) ?? name)
        : (manager?.teamName ?? manager?.preferredName ?? name);
      return choice(id, label, false);
    }),
  );
}

// The Feature teams column, naming the teams each person is on, which are changed on the teams
// themselves, or none for readers who are not sent feature teams.
function featureTeamsColumn(people: readonly Person[]): Column | undefined {
  if (!people.some(({ featureTeams }) => featureTeams !== undefined)) {
    return undefined;
  }
  const teams = new Map(
    people.flatMap(({ featureTeams = [] }) =>
      featureTeams.map((team) => [team.id, team] as const),
    ),
  );
  return {
    key: "featureTeams",
    kind: "choice",
    label: builtInColumnNames.get("featureTeams") as string,
    required: false,
    multiple: true,
    choices: byLabel(
      [...teams.values()].map(({ id, name }) => choice(id, name, false)),
    ),
    choiceColour: (id) => teams.get(id)?.colour ?? null,
    emptyLabel: "No feature team",
    readOnly: true,
    value: (person) => (person.featureTeams ?? []).map(({ id }) => id),
    live: () => [],
    change: () => ({}),
  };
}

const asIds = (value: CellValue) => value as string[];

// A single choice as a cell's value: the one chosen, or none.
export const chosen = (id: string | null | undefined): string[] =>
  typeof id === "string" ? [id] : [];

// The columns made for each set of people, which stays the same while the page shows it, so the
// choices are not made again each time the table is drawn.
const madeFor = new WeakMap<
  readonly Person[],
  { day: string; lists: readonly List[]; columns: [Column, Column] }
>();

// The Reports to column, picking from the people and planned managers given, and the Reporting team
// column, which follows from it.
function reportingColumns(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): [Column, Column] {
  const made = madeFor.get(people);
  if (made?.day === today && made.lists === lists) return made.columns;
  const columns = makeReportingColumns(people, lists, today);
  madeFor.set(people, { day: today, lists, columns });
  return columns;
}

function makeReportingColumns(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): [Column, Column] {
  // People report only to people; a planned hire reports to a person or another planned hire.
  const hires = new Set(people.filter(isHire).map(({ id }) => id));
  const manager: Column = {
    key: "managerId",
    kind: "choice",
    // Every built-in column is named.
    label: builtInColumnNames.get("managerId") as string,
    required: false,
    multiple: false,
    choices: managerChoices(people, lists, today),
    pickableOn: (offeredChoice, row, kind) =>
      !hires.has(offeredChoice.id) ||
      (hiresOnly(kind) && offeredChoice.id !== row?.id),
    emptyLabel: "No manager",
    choiceNoun: "manager",
    retiredLabel: noLongerOffered,
    value: (person) => chosen(person.manager?.id),
    live: (draft) => chosen(draft.live.managerId),
    change: (value) => ({ managerId: asIds(value)[0] ?? null }),
  };
  return [
    {
      ...manager,
      // A draft changing only the coming manager leaves today's as it is.
      live: (draft, person) =>
        chosen(
          draft.changed.includes("managerId") || person === undefined
            ? draft.live.managerId
            : person.manager?.id,
        ),
      changesWith: ["managerId", ...comingKeys],
      // Gone by today while someone still reports to them, for readers who may see when people leave.
      status: (person) =>
        person.managerLeft === true ? leftWarning : undefined,
      facts: (person) => <ComingManager person={person} />,
      trailingChars: comingChars(people),
      widestChars: comingWidestChars,
      liveWords: (person) => liveWithComing(person, people),
    },
    {
      ...manager,
      key: "team",
      label: builtInColumnNames.get("team") as string,
      choices: teamChoices(people),
      emptyLabel: "No team",
      readOnly: true,
      changesWith: ["managerId"],
      change: () => ({}),
    },
  ];
}

export interface PeopleColumnOptions {
  showPosition?: boolean;
  showHireDates?: boolean;
  canAddHires?: boolean;
  linkedFeatures?: readonly Choice[];
  effortConversions?: EffortConversions | undefined;
}

// The People table's columns, in the order given by their keys: each row's name, optional for a
// planned hire, its ID, and position, from the built-in Positions list, for those who may see them,
// whether they have reports, its state, Hired for every person, start dates, for those sent people's
// or hires' dates, end dates, their manager, for those who may see it, the date their manager is
// theirs from, their team, feature teams, and the added columns, which planned hires have too. A column the order does not name yet comes at
// the end. Managers are picked from the people given.
export function columnsFor(
  fields: readonly Field[],
  lists: readonly List[],
  order: readonly string[],
  showDates: boolean,
  people: readonly Person[] = [],
  {
    showPosition = true,
    showHireDates = showDates,
    canAddHires = false,
    linkedFeatures = [],
    effortConversions,
  }: PeopleColumnOptions = {},
): Column[] {
  const builtIn = (
    key: DetailKey,
    kind: Column["kind"],
    required = false,
    maxLength?: number,
  ) =>
    fieldColumn<Person, RowChange>(key, kind, {
      // Every built-in column is named.
      label: builtInColumnNames.get(key) as string,
      required,
      choices: [],
      multiple: false,
      maxLength,
    });
  // Built-in columns only people have.
  const onPeopleOnly = (column: Column): Column => ({
    ...column,
    offeredOn: peopleOnly,
  });
  const [manager, team] = reportingColumns(people, lists, today());
  const linkable = {
    people: linkablePeople(people, lists, today()),
    features: linkedFeatures,
  };
  const featureTeams = featureTeamsColumn(people);
  const position: Column = {
    key: "positionId",
    kind: "choice",
    // Every built-in column is named.
    label: builtInColumnNames.get("positionId") as string,
    required: true,
    multiple: false,
    // Only live positions, since a position must be a choice the list already has.
    choices: (
      lists.find(({ builtIn }) => builtIn === "positions")?.choices ?? []
    ).filter(({ draft }) => draft?.action !== "created"),
    value: (person) =>
      person.positionId === undefined ? [] : [person.positionId],
    live: (draft) => chosen(draft.live.positionId),
    // A required column is never saved empty, so a change always holds a position.
    change: (value) => ({ positionId: asIds(value)[0] }),
  };
  // Readers who cannot see the hiring states list are sent none, and see no State column.
  const statesList = lists.find(({ builtIn }) => builtIn === "hiring-states");
  const states = (statesList?.choices ?? []).filter(
    ({ draft }) => draft?.action !== "created",
  );
  const firstProposed = states.find(
    (option) => option.meaning === "proposed" && offered(option),
  );
  const firstHired = states.find(
    (option) => option.meaning === "hired" && offered(option),
  );
  const state: Column = {
    key: "stateId",
    kind: "choice",
    label: builtInColumnNames.get("stateId") as string,
    required: true,
    multiple: false,
    choices: states,
    // A record being added may be given the state of any kind the user may add, which decides its
    // kind: Hired or Left, as the end date given decides, which the server checks, or, for those who
    // may add planned hires, Proposed or Open. A planned hire is Proposed or Open, and hired by
    // filling it. A person is Hired, or Left once their end date has passed, which the state they
    // show already says, so they are offered only states of its meaning.
    pickableOn: (option, row, rowKind) => {
      const makes = kindOfMeaning(option.meaning);
      if (row === undefined) {
        return makes === personKind || (canAddHires && makes === hireKind);
      }
      if (hiresOnly(rowKind)) return makes === hireKind;
      const meaning = states.find(({ id }) => id === row.stateId)?.meaning;
      return option.meaning === meaning;
    },
    value: (row) => chosen(row.stateId),
    live: (draft) => chosen(draft.live.stateId),
    // Every row has a state, so a change always holds one.
    change: (value) => ({ stateId: asIds(value)[0] }),
    // A new planned hire starts in the first state meaning Proposed, and a new person in the first
    // meaning Hired.
    newRowValue: (rowKind) => {
      const first = hiresOnly(rowKind) ? firstProposed : firstHired;
      return first === undefined ? [] : [first.id];
    },
  };
  const start =
    showDates || showHireDates ? [startColumn(showDates, showHireDates)] : [];
  return inOrder(
    [
      {
        ...builtIn("preferredName", "text", true, personLengths.preferredName),
        requiredOn: peopleOnly,
        // A planned hire with no name of its own goes by its position and ID.
        standIn: (row: Person) => rowName(row, lists),
      },
      {
        ...builtIn("employeeId", "text", true, personLengths.employeeId),
        // Cleared, a planned hire's ID is a temporary one.
        requiredOn: peopleOnly,
      },
      ...(showPosition ? [position] : []),
      builtIn("isManager", "flag"),
      ...(statesList === undefined ? [] : [state]),
      ...start,
      ...(showDates ? [onPeopleOnly(builtIn("endDate", "date"))] : []),
      manager,
      ...(showDates
        ? [
            // Fathom takes today, or a new person's start date, when no date is given.
            onPeopleOnly({
              ...builtIn("managerFrom", "date"),
              change: (value: CellValue) =>
                value === "" ? {} : { managerFrom: value as string },
            }),
          ]
        : []),
      team,
      ...(featureTeams === undefined ? [] : [featureTeams]),
      // A column's type is the kind of its cells. Nothing is required of a planned hire.
      ...fields.map((field): Column => ({
        ...addedColumn<Person, RowChange>(field, lists, fields, {
          linkable,
          conversions: effortConversions,
        }),
        requiredOn: (kind: string) => field.required && peopleOnly(kind),
      })),
    ],
    order,
  );
}

// The name of a person's own team, which their details hold, since People's table doesn't.
export const teamNameColumn: Column = {
  ...fieldColumn<Person, RowChange>("teamName", "text", {
    label: builtInFieldNames.get("teamName") as string,
    required: false,
    choices: [],
    multiple: false,
    maxLength: personLengths.teamName,
  }),
  offeredOn: peopleOnly,
};

const expectedWords = "Expected";

// A planned hire's Start marked Expected, wherever it has one.
const expectedMark = (shown: (row: Person) => string) => (row: Person) =>
  isHire(row) && shown(row) !== "" && <FactBox>{expectedWords}</FactBox>;

// A Start column wide enough for its longest value, a draft's dot and the Expected box beside it.
const withExpectedRoom = (column: Column): Column => ({
  ...column,
  cellChars:
    cellKinds[column.kind].width(column, 0) +
    draftMarkChars +
    factBoxChars(expectedWords),
});

// Start: people's start dates and planned hires' target dates, for readers sent them, and, for
// readers sent people's dates but not a hire's target date, the month it is expected, which they
// can't change. A planned hire's target date is part of the hiring plan, not a personal detail, so
// readers who see the plan but not people's dates see Start for hires alone.
function startColumn(showDates: boolean, showHireDates: boolean): Column {
  const value = (row: Person) => startOf(row, showHireDates);
  return withExpectedRoom({
    ...fieldColumn<Person, RowChange>("startDate", "date", {
      label: builtInColumnNames.get("startDate") as string,
      required: false,
      choices: [],
      multiple: false,
    }),
    breaksDown: true,
    value,
    facts: expectedMark(value),
    ...(showDates ? {} : { offeredOn: hiresOnly }),
    ...(showHireDates ? {} : { readOnlyOn: hiresOnly }),
  });
}

// The only value changed from another day, since the rest take no date.
export const datedKey = "managerId";

const builtInGroupings = ["managerId", "featureTeams", "positionId", "stateId"];

// The built-in groupings whose choices are listed by name.
const groupedByName = new Set(["managerId", "featureTeams"]);

// Reporting team follows from Reports to, so isn't offered apart.
function peopleGroupings(columns: readonly Column[]): RowGrouping<Person>[] {
  const teamOf = new Map(
    columns
      .find(({ key }) => key === "team")
      ?.choices.map(({ id, label }) => [id, label]),
  );
  const managerHeading = ({ id, label }: Choice) => {
    const team = teamOf.get(id);
    return team === undefined || team === label ? label : `${label}, ${team}`;
  };
  return [
    ...builtInGroupings.flatMap((key) =>
      columns.filter((column) => column.key === key),
    ),
    ...columns.filter(
      (column) => column.field !== undefined && holdsChoices(column),
    ),
  ].map((column) =>
    byChoice(column, {
      ...(column.key === "managerId" ? { headingOf: managerHeading } : {}),
      ...(groupedByName.has(column.key) ? { holds: "names" as const } : {}),
    }),
  );
}

// Made once, so the table's Key column is made again only when the people change.
const personRowKeyOf = (row: Person) =>
  personKeyOf({ keyNumber: row.keyNumber, hire: isHire(row) });

const noTeamColour = (): PaletteColour | null => null;

// The team columns in their teams' colours: Reporting team in its manager's team's, the team it
// names, and Team name in the person's own.
export const withTeamColours = (
  columns: readonly Column[],
  teamColourOf: (personId: string) => PaletteColour | null,
): Column[] =>
  columns.map((column) => {
    if (column.key === "team") {
      return {
        ...column,
        colour: ({ manager }: Person) =>
          manager === undefined || manager === null
            ? null
            : teamColourOf(manager.id),
        choiceColour: teamColourOf,
      };
    }
    return column.key === "teamName"
      ? { ...column, colour: ({ id }: Person) => teamColourOf(id) }
      : column;
  });

function peopleTable(
  // The columns and lists as the Draft menu's choice shows them, which the rows can be grouped by.
  schema: { fields: readonly Field[]; lists: readonly List[] },
  showDates: boolean,
  seesHiringPlan: boolean,
  showPosition: boolean,
  people: readonly Person[],
  lists: readonly List[],
  canEditHires: boolean,
  onOpen: ((person: Person) => void) | undefined,
  onFill: ((hire: Person) => void) | undefined,
  dataClasses: DataClasses,
  changesFrom: ChangesFrom | undefined,
  teamColourOf: (personId: string) => PaletteColour | null,
  asOn: string,
  linkedFeatures: readonly Choice[],
  effortConversions: EffortConversions | undefined,
): RecordTable<Person, RowChange, RowRequest> {
  const kindOf = (row: Person) => row.kind ?? personKind;
  // Each built-in column's class, as the server decides who is sent it. A Start column showing
  // planned hires' target dates alone is part of the hiring plan, not people's start dates.
  const classed = (shown: readonly List[]) => {
    const listClass = (key: string) =>
      shown.find(({ builtIn }) => builtIn === key)?.visibility ?? "general";
    const builtInClasses = builtInColumnTiers({
      positionTier: listClass("positions"),
      stateTier: listClass("hiring-states"),
      dataClasses,
    });
    return (column: Column): Column =>
      column.dataClass !== undefined ||
      (column.key === "startDate" && !showDates)
        ? column
        : { ...column, dataClass: builtInClasses.get(column.key) };
  };
  const hireIds = new Set(people.filter(isHire).map(({ id }) => id));
  const fillable = (row: Person) => !isPending(row) && canFill(row, lists);
  const columnsShown = (
    shownFields: readonly Field[],
    shownLists: readonly List[],
    order: readonly string[],
    records: readonly Person[],
  ) =>
    withTeamColours(
      columnsFor(shownFields, shownLists, order, showDates, records, {
        showPosition,
        showHireDates: seesHiringPlan,
        canAddHires: canEditHires,
        linkedFeatures,
        effortConversions,
      }),
      teamColourOf,
    );
  return {
    label: "People",
    groupings: peopleGroupings(
      columnsShown(schema.fields, schema.lists, [], people),
    ),
    exported: {
      recordedAs: "people",
      asOn,
      // Planned hires' rows are the hiring plan, whatever columns are exported, to a reader sent the
      // plan; others are sent only approved hires, whose columns carry their own classes.
      held: (rows, show) => [
        ...(seesHiringPlan && rows.some(isHire)
          ? [
              {
                field: "hiringPlan" as const,
                name: classifiedFieldNames.hiringPlan,
                dataClass: dataClasses.hiringPlan,
              },
            ]
          : []),
        // A person's drafted manager is a past manager to come, so is as past managers are, though
        // live managers are General; a planned hire's is the hiring plan's.
        ...(show !== "live" &&
        rows.some(
          (row) =>
            !isHire(row) && row.draft?.changed.includes("managerId") === true,
        )
          ? [
              {
                field: "managerHistory" as const,
                name: classifiedFieldNames.managerHistory,
                dataClass: dataClasses.managerHistory,
              },
            ]
          : []),
      ],
    },
    one: "person",
    noun: "people",
    countKinds: peopleAndHires(isHire),
    countInGroup: peopleAndHiresInGroup(isHire),
    kinds: [personKind, hireKind],
    kindOf,
    newRowLabel: (kind) =>
      kind === hireKind ? "New planned hire" : "New person",
    removeLabel: (row) =>
      isHire(row) ? "Remove planned hire" : "Remove person",
    nameOf: (row) => rowName(row, lists),
    nameColumn: "preferredName",
    // On another day only people's managers change, from that day, while their line can.
    readOnlyRecord: (row) =>
      changesFrom === undefined
        ? isHire(row) && !canEditHires
        : isHire(row) || !managerChangesFrom(row.id, changesFrom),
    columnsFor: (shownFields, shownLists, order, records) =>
      columnsShown(shownFields, shownLists, order, records)
        .map(classed(shownLists))
        .map((column) =>
          changesFrom === undefined || column.key === datedKey
            ? column
            : { ...column, readOnly: true },
        )
        .map((column) =>
          column.key === "preferredName" &&
          onOpen !== undefined &&
          onFill !== undefined
            ? {
                ...column,
                mark: (row: Person) =>
                  fillable(row) && (
                    <FillHireButton
                      name={rowName(row, lists)}
                      onFill={() => {
                        onFill(row);
                      }}
                    />
                  ),
                trailingChars: (row: Person) =>
                  fillable(row) ? fillHireChars : 0,
              }
            : column,
        ),
    liveRecords: livePeople,
    draftFields: (person, draft, fields, lists) =>
      personDraftFields(person, draft, fields, lists, people, linkedFeatures),
    recordProblem,
    request: requestFromChanges,
    kindOfNewRow: (values) =>
      kindOfState(lists, asIds(values.stateId ?? [])[0]),
    drafts: (ids) => ({
      ...noDrafts(),
      people: ids.filter((id) => !hireIds.has(id)),
      plannedHires: ids.filter((id) => hireIds.has(id)),
    }),
    ...(onOpen === undefined ? {} : { showDetails: onOpen }),
    keyOf: personRowKeyOf,
  };
}

type PeopleGridProps = Omit<
  RecordGridProps<Person, RowChange, RowRequest>,
  "records" | "table"
> & {
  // Everyone and every planned hire the user may see; the view decides which are shown, and in
  // what order.
  people: Person[];
  showDates: boolean;
  // Whether the user is sent the hiring plan: planned hires' target dates, drafts and history, which
  // an export of their rows then holds.
  seesHiringPlan: boolean;
  // Whether the user sees the Positions list's tier; without it they see no Position column and
  // cannot add people, who each need a position.
  showPosition?: boolean;
  // Whether the user may change planned hires, as well as people.
  canEditHires?: boolean;
  // The classes the organization keeps people's details in, which mark the columns holding them.
  dataClasses?: DataClasses;
  // Shows a person's details beside the table.
  onOpen?: ((person: Person) => void) | undefined;
  // Starts filling a planned hire in its details, for those who may.
  onFill?: ((hire: Person) => void) | undefined;
  // The day People shows, when a change of manager is made from it rather than today.
  changesFrom?: ChangesFrom | undefined;
  // The colour of the team each person leads, which the team columns show.
  teamColourOf?: (personId: string) => PaletteColour | null;
  // The day People shows, which an export says it is as on; today when not given.
  day?: string | undefined;
  // The features a Record column may link a row to, for a role that sees them.
  linkedFeatures?: readonly Choice[];
  // What an Effort column is shown in other units by, where the role is sent it.
  effortConversions?: EffortConversions | undefined;
};

export function PeopleGrid({
  people,
  showDates,
  seesHiringPlan,
  showPosition = true,
  canEditHires = false,
  dataClasses = defaultClasses,
  onOpen,
  onFill,
  changesFrom,
  teamColourOf = noTeamColour,
  day,
  linkedFeatures = [],
  effortConversions,
  ...props
}: PeopleGridProps) {
  // Its handlers the same while given, so the table is made again only when what it shows changes.
  const opens = useSteadyGiven(onOpen);
  const fills = useSteadyGiven(onFill);
  const show = props.withDrafts === false ? "live" : props.view.show;
  const { fields, lists } = props;
  const shownDay = day ?? today();
  // Given anew with each change of address, so kept while they read the same.
  const classes = useSteadyValue(dataClasses);
  const table = useMemo(
    () =>
      peopleTable(
        shownSchema(show, fields, lists),
        showDates,
        seesHiringPlan,
        showPosition,
        people,
        lists,
        canEditHires,
        opens,
        fills,
        classes,
        changesFrom,
        teamColourOf,
        shownDay,
        linkedFeatures,
        effortConversions,
      ),
    [
      show,
      fields,
      lists,
      showDates,
      seesHiringPlan,
      showPosition,
      people,
      canEditHires,
      opens,
      fills,
      classes,
      changesFrom,
      teamColourOf,
      shownDay,
      linkedFeatures,
      effortConversions,
    ],
  );
  return (
    <RecordGrid
      records={people}
      table={table}
      canAdd={showPosition && changesFrom === undefined}
      rowActions={changesFrom === undefined}
      {...props}
    />
  );
}

// What People has: its built-in columns and the added ones the reader is sent, drafts included,
// which it may also be grouped by; nothing is known until they are read.
export function peopleKeys(
  fields: readonly Field[] | undefined,
): TableKeys | undefined {
  if (fields === undefined) return undefined;
  const has = (key: string) =>
    builtInColumnNames.has(key) || fields.some(({ id }) => id === key);
  return { column: has, grouping: has };
}
