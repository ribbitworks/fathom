// SPDX-License-Identifier: Apache-2.0

// The drafts a reader sees, as entries naming each one's record, kind, maker and changes, built from
// what the Drafts page reads.

import {
  calculationInWords,
  calculationSchema,
  anyCycleField,
  type ChangeValue,
  type Choice,
  type ColumnTable,
  columnTablePolicies,
  type DecidedKind,
  type FeatureTeam,
  type List,
  isNoteField,
  namingFields,
  type LinkedRecord,
  notePlainText,
  type OrgChartPerson,
  type Allocations,
  type Permission,
  type Person,
  type PersonDraft,
  type PlanChoices,
  type PlanningSettingsShown,
  type ProjectPlan,
  type RecordType,
  type Cycle,
  type ReleaseStream,
  type ReleaseStreams,
} from "@fathom/shared";
import {
  addedClass,
  describeAdded,
  describeField,
  describeValue,
  setBackPhrase,
} from "./changes.ts";
import {
  type DraftField,
  fieldPhrase,
  fieldSetBack,
  personDraftFields,
} from "./draft-details.tsx";
import { type Entry, entry } from "./draft-entry.ts";
import type { Columns } from "./drafts.ts";
import { teamPersonNamer } from "./feature-teams.ts";
import { linkableFrom, tablesLinked } from "./linkable-records.ts";
import { liveLists, ownListChanges } from "./lists.ts";
import { ownChangesOf } from "./live-records.ts";
import type { PeopleData } from "./people.ts";
import { liveAmong } from "./people-departed.ts";
import { columnsFor } from "./people-grid.tsx";
import { isHire, rowName } from "./people-rows.ts";
import type { Phrase } from "./phrase.tsx";
import {
  planningSettingsNode,
  planningSettingsRef,
  settingsDraftWords,
} from "./planning-settings.ts";
import { planDraftFields } from "./project-grids.tsx";
import {
  allPlanColumns,
  listedPlanRecords,
  planColumnsByTable,
  planNodes,
  tableChoices,
} from "./projects.ts";
import { type AnyRecordDraft, recordKey } from "./record-drafts.ts";
import { readsAsShared } from "./drafts-as-shared.ts";
import {
  allocationNode,
  draftedAllocations,
} from "./allocation-draft-words.ts";
import { columnsWithReleases, recordNodes, shownColour } from "./releases.ts";
import { formatDay, wordsOf } from "./day-formats.ts";
import { addedColumnsOf, type LinkableRecords } from "./added-columns.ts";
import { draftFieldsOf } from "./plan-table.tsx";
import type { Column } from "./record-table.ts";

interface Drafted {
  person: Person;
  draft: PersonDraft;
}

// Every person with a draft, newest draft first, and those with no time recorded last.
function draftedPeople(data: PeopleData): Drafted[] {
  return data.people
    .flatMap((person) =>
      person.draft === undefined ? [] : [{ person, draft: person.draft }],
    )
    .sort((a, b) => (b.draft.madeAt ?? "").localeCompare(a.draft.madeAt ?? ""));
}

interface Credited {
  editors?: (string | null)[] | undefined;
  changedBy?: Record<string, string | null> | undefined;
}

// What changed in a field, naming who changed it when several people changed the draft, since
// their changes make one draft.
function credited(text: Phrase, key: string, draft: Credited): Phrase {
  if ((draft.editors?.length ?? 0) < 2) return text;
  const by = new Map(Object.entries(draft.changedBy ?? {}));
  return by.has(key) ? [...text, ` (${by.get(key) ?? "Fathom"})`] : text;
}

// A plan record's value in a draft, with a note as its words without their formatting, as the change
// history shows it.
const draftValue = (
  kind: RecordType | undefined,
  field: string,
  value: unknown,
): ChangeValue =>
  kind !== undefined && isNoteField(kind, field) && typeof value === "string"
    ? notePlainText(value)
    : ((value ?? null) as ChangeValue);

// A release's cycles by their names, live and as drafted, as its schedule lays them out.
interface CycleNames {
  live: (startsOn: string) => string | undefined;
  drafted: (startsOn: string) => string | undefined;
}

// A draft's field in words, a record being added naming the value alone, as Change history does.
const fieldWords = (field: DraftField, action: string): Phrase | undefined =>
  action === "created" && field.phrase === undefined
    ? describeAdded(field.field)
    : fieldPhrase(field);

// The lines of a draft's fields, each credited to its maker.
const fieldLines = (
  fields: readonly DraftField[],
  draft: { action: string } & Credited,
): Phrase[] =>
  fields.flatMap((field) => {
    const line = fieldWords(field, draft.action);
    return line === undefined ? [] : [credited(line, field.key, draft)];
  });

// A value a draft gives a field, a release's cycle by its name where its schedule names it.
const namedValue = (
  kind: RecordType | undefined,
  field: string,
  value: unknown,
  cycleName: ((startsOn: string) => string | undefined) | undefined,
): ChangeValue =>
  anyCycleField.has(field) && typeof value === "string"
    ? (wordsOf("cycle", cycleName)(value) ?? value)
    : draftValue(kind, field, value);

// What a list's, choice's, or plan record's draft changes, field by field, from its live value; for
// one added, each value it is added with but its name, leaving out those empty or not ticked.
function configFields(
  draft: { action: string; changed: string[]; live: object } & Credited,
  now: Record<string, unknown>,
  kind?: RecordType,
  cycles?: CycleNames,
): Phrase[] {
  if (draft.action === "created") {
    return draft.changed.flatMap((field) => {
      // The fields are the record's own, as its draft names them.
      // eslint-disable-next-line security/detect-object-injection
      const value = namedValue(kind, field, now[field], cycles?.drafted);
      const line =
        namingFields.has(field) || value === false
          ? undefined
          : describeValue(field, value, kind);
      return line === undefined ? [] : [credited(line, field, draft)];
    });
  }
  if (draft.action !== "changed") return [];
  return draft.changed.map((field) =>
    credited(
      describeField(
        {
          field,
          // The fields are the record's own, as its draft names them.
          /* eslint-disable security/detect-object-injection */
          oldValue: namedValue(
            kind,
            field,
            (draft.live as Record<string, unknown>)[field],
            cycles?.live,
          ),
          newValue: namedValue(kind, field, now[field], cycles?.drafted),
          /* eslint-enable security/detect-object-injection */
        },
        kind,
      ),
      field,
      draft,
    ),
  );
}

// A new order, from the live one, named as a field is, with each order marked.
const orderPhrase = (live: string[], drafted: string[]): Phrase => [
  { strong: "Order" },
  " from ",
  { value: live.join(", ") },
  " to ",
  { value: drafted.join(", ") },
];

// Every draft of a list, a choice, or a list's order, as entries.
function listEntries(lists: readonly List[]): Entry[] {
  const liveLabels = new Map(
    liveLists(lists).flatMap(({ choices }) =>
      choices.map(({ id, label }) => [id, label]),
    ),
  );
  return lists.flatMap((list) => [
    ...(list.draft
      ? [
          entry(
            `list ${list.id}`,
            list.draft,
            "list",
            list.name,
            list.draft.action === "created"
              ? [
                  ...addedClass(list.visibility),
                  ...configFields(
                    {
                      ...list.draft,
                      changed: list.draft.changed.filter(
                        (field) => field !== "visibility",
                      ),
                    },
                    list,
                  ),
                ]
              : configFields(ownListChanges(list.draft), list),
            { kind: "list", listId: list.id },
            { kind: "list", keyNumber: list.keyNumber },
          ),
        ]
      : []),
    ...list.choices.flatMap((choice: Choice) =>
      choice.draft
        ? [
            entry(
              `choice ${choice.id}`,
              choice.draft,
              "list-item",
              `${choice.label} in ${list.name}`,
              configFields(choice.draft, choice),
              { kind: "choice", listId: list.id, choiceId: choice.id },
              { kind: "list", keyNumber: list.keyNumber },
            ),
          ]
        : [],
    ),
    ...(list.orderDraft
      ? [
          entry(
            `order ${list.id}`,
            list.orderDraft,
            "choice-order",
            list.name,
            [
              orderPhrase(
                list.orderDraft.live.map(
                  (id) => liveLabels.get(id) ?? "a removed choice",
                ),
                list.choices.map(({ label }) => label),
              ),
            ],
            { kind: "order", listId: list.id },
            { kind: "list", keyNumber: list.keyNumber },
          ),
        ]
      : []),
  ]);
}

// Every draft of a table's column, as entries, each named as its table's columns are.
function columnEntries(
  data: Pick<PeopleData, "fields">,
  lists: readonly List[],
  columnName: (name: string) => string = (name) => name,
  table: ColumnTable = "people",
): Entry[] {
  // A web link column has no list, and a list not sent to the reader goes unnamed.
  const listName = (id: unknown) =>
    lists.find((list) => list.id === id)?.name ?? null;
  // A calculation names its columns, by the names the reader is sent.
  const calculationWords = (value: unknown) => {
    const calculation = calculationSchema.safeParse(value).data;
    return calculation === undefined
      ? null
      : calculationInWords(
          calculation,
          (id) => data.fields.find((field) => field.id === id)?.name,
        );
  };
  return [
    ...data.fields.flatMap((field) =>
      field.draft
        ? [
            entry(
              `column ${field.id}`,
              field.draft,
              "field",
              columnName(field.name),
              field.draft.action === "created"
                ? addedClass(field.visibility)
                : // Lists are named, not identified, on both sides of a change.
                  configFields(
                    {
                      ...field.draft,
                      live: {
                        ...field.draft.live,
                        ...(field.draft.live.listId === undefined
                          ? {}
                          : { listId: listName(field.draft.live.listId) }),
                        ...(field.draft.live.calculation === undefined
                          ? {}
                          : {
                              calculation: calculationWords(
                                field.draft.live.calculation,
                              ),
                            }),
                      },
                    },
                    {
                      ...field,
                      listId: listName(field.listId),
                      calculation: calculationWords(field.calculation),
                    },
                  ),
              { kind: "column", id: field.id, table: field.table ?? table },
              {
                kind: "column",
                keyNumber: field.keyNumber,
                table: field.table ?? table,
              },
            ),
          ]
        : [],
    ),
  ];
}

function personEntries(
  data: PeopleData,
  lists: readonly List[],
  linked: LinkableRecords,
  now: string,
): Entry[] {
  return draftedPeople(data).map((drafted) => {
    const fields =
      drafted.draft.action === "deleted"
        ? []
        : ownChangesOf(
            personDraftFields(
              drafted.person,
              drafted.draft,
              data.fields,
              lists,
              now,
              data.people,
              linked,
            ),
            () => columnsFor(data.fields, lists, [], true, data.people),
            drafted.person,
            (records) => liveAmong(data.people, records),
          );
    const one = entry(
      `person ${drafted.person.id}`,
      drafted.draft,
      isHire(drafted.person) ? "planned-hire" : "person",
      isHire(drafted.person)
        ? rowName(drafted.person, lists)
        : drafted.person.preferredName,
      fieldLines(fields, drafted.draft),
      {
        kind: isHire(drafted.person) ? "planned-hire" : "person",
        id: drafted.person.id,
      },
      {
        kind: isHire(drafted.person) ? "hire" : "person",
        keyNumber: drafted.person.keyNumber,
      },
    );
    return { ...one, setBackDetails: fields.map(fieldSetBack) };
  });
}

// Every draft of a release stream, a change of its cycles, or a release, as entries.
function recordEntries(releases: ReleaseStreams): Entry[] {
  const addedToReleases = addedColumnsOf<never, never>(releases.releaseColumns);
  const addedToSchedules = addedColumnsOf<never, never>(
    releases.scheduleColumns,
  );
  const of = (
    type: RecordType,
    record: {
      id: string;
      draft?: AnyRecordDraft | undefined;
    },
    now: Record<string, unknown>,
    name: string,
    // A stream's changes of cycles open as its schedule does.
    place: LinkedRecord,
    // The columns added to the record's table, whose values its draft may change.
    added: readonly Column<never, never>[] = [],
    cycles?: CycleNames,
  ): Entry[] => {
    const { draft } = record;
    if (draft === undefined) return [];
    const inAdded = new Set(added.map(({ key }) => key));
    return [
      entry(
        `${type} ${record.id}`,
        draft,
        type,
        name,
        [
          ...configFields(
            {
              ...draft,
              changed: draft.changed.filter((field) => !inAdded.has(field)),
            },
            now,
            type,
            cycles,
          ),
          ...fieldLines(
            draftFieldsOf(added, now as never, draft as never),
            draft,
          ),
        ],
        { kind: "record", ref: { type, id: record.id } },
        place,
      ),
    ];
  };
  const onSchedules = (stream: ReleaseStream): LinkedRecord => ({
    kind: "schedule",
    keyNumber: stream.keyNumber,
  });
  const namesIn =
    (cycles: readonly Cycle[]) =>
    (startsOn: string): string | undefined =>
      cycles.find((cycle) => cycle.startsOn === startsOn)?.name;
  const cycleNamesOf = (stream: ReleaseStream): CycleNames => ({
    live: namesIn(stream.liveCycles ?? stream.cycles),
    drafted: namesIn(stream.cycles),
  });
  return releases.streams.flatMap((stream) => [
    ...of(
      "release-stream",
      stream,
      stream,
      stream.name,
      onSchedules(stream),
      addedToSchedules,
    ),
    ...stream.patterns.flatMap((pattern) =>
      of(
        "cycle-pattern",
        pattern,
        { ...pattern, length: String(pattern.length) },
        `${stream.name} from ${formatDay(pattern.startsOn)}`,
        onSchedules(stream),
      ),
    ),
    ...stream.releases.flatMap((release) =>
      of(
        "release",
        release,
        release,
        `${release.name} in ${stream.name}`,
        { kind: "release", keyNumber: release.keyNumber },
        addedToReleases,
        cycleNamesOf(stream),
      ).map((one) => ({ ...one, colour: shownColour(release.colour) })),
    ),
  ]);
}

// Each drafted allocation, named as its person on its work, by People's names, which hold those
// who have left or are still to start, and planned hires.
const namedAllocations = (
  allocations: Allocations,
  people: PeopleData,
  lists: readonly List[],
) => {
  const names = new Map(
    people.people.map((person) => [person.id, rowName(person, lists)]),
  );
  return draftedAllocations(allocations, (holder) => names.get(holder));
};

// Each allocation's draft, opening its details on Capacity.
function allocationEntries(
  named: ReturnType<typeof namedAllocations>,
): Entry[] {
  return named.map(({ allocation, name, details, setBack }) => ({
    ...entry(
      `allocation ${allocation.id}`,
      allocation.draft,
      "allocation",
      name,
      [details],
      { kind: "record", ref: { type: "allocation", id: allocation.id } },
      { kind: "allocation", id: allocation.id },
    ),
    setBackDetails: [setBack],
  }));
}

const planningSettingsName = "Planning settings";

// The draft of the planning settings, as an entry, with each setting it changes.
function settingsEntries(settings: PlanningSettingsShown): Entry[] {
  const { draft } = settings;
  if (draft === undefined) return [];
  return [
    entry(
      `planning-settings ${planningSettingsRef.id}`,
      draft,
      "planning-settings",
      planningSettingsName,
      configFields(...settingsDraftWords(draft, settings), "planning-settings"),
      { kind: "record", ref: planningSettingsRef },
      "planning-settings",
    ),
  ];
}

const settingsNodes = (settings: PlanningSettingsShown | undefined) =>
  settings === undefined ? [] : [planningSettingsNode(settings)];

const nothingLeftInTeamDraft: Phrase = [
  "Nothing is left to change, since everyone this draft named has left",
];

// Every draft of a feature team, as entries, naming leads from its names and the org chart.
function teamEntries(
  teams: readonly FeatureTeam[],
  people: readonly OrgChartPerson[],
): Entry[] {
  return teams.flatMap((team): Entry[] => {
    const { draft } = team;
    if (draft === undefined) return [];
    const nameOf = teamPersonNamer(team, people);
    const valueOf = (key: string, from: "live" | "now"): ChangeValue => {
      const source = from === "live" ? draft.live : team;
      if (key === "name") return source.name ?? null;
      if (key === "leadId") {
        return source.leadId == null ? null : nameOf(source.leadId);
      }
      if (key === "leadFrom" && from === "now" && draft.leadDay !== undefined) {
        return formatDay(draft.leadDay);
      }
      if (
        key === "hireLeadFrom" &&
        from === "now" &&
        draft.hireLeadDay !== undefined
      ) {
        return formatDay(draft.hireLeadDay);
      }
      return null;
    };
    const changeLine = (key: string): Phrase =>
      credited(
        describeField({
          field: key,
          oldValue: valueOf(key, "live"),
          newValue: valueOf(key, "now"),
        }),
        key,
        draft,
      );
    // A team added or removed names each value it has.
    const valueLine = (key: string): Phrase[] => {
      const line = describeValue(key, valueOf(key, "now"));
      return line === undefined ? [] : [credited(line, key, draft)];
    };
    const details =
      draft.action === "changed"
        ? [
            ...draft.changed.map(changeLine),
            ...(draft.changed.length === 0 ? [nothingLeftInTeamDraft] : []),
          ]
        : [
            ...valueLine("leadId"),
            ...(draft.leadDay === undefined ? [] : valueLine("leadFrom")),
            ...(draft.hireLeadDay === undefined
              ? []
              : valueLine("hireLeadFrom")),
          ];
    return [
      {
        ...entry(
          `feature-team ${team.id}`,
          draft,
          "feature-team",
          team.name,
          details,
          { kind: "feature-team", id: team.id },
          { kind: "team", keyNumber: team.keyNumber },
        ),
        colour: team.colour,
      },
    ];
  });
}

// Every draft of the plan's records, as entries.
function planEntries(
  plan: ProjectPlan,
  picks: PlanChoices,
  streams: readonly ReleaseStream[],
  linked: LinkableRecords,
): Entry[] {
  const offered = { ...tableChoices(plan, picks, streams), linked };
  return listedPlanRecords(plan, streams).flatMap(({ kind, record, name }) => {
    const { draft } = record;
    if (draft === undefined) return [];
    const ref = { type: kind, id: record.id };
    return [
      entry(
        recordKey(ref),
        draft,
        kind,
        name,
        fieldLines(planDraftFields(kind, record, offered), draft),
        { kind: "record", ref },
        { kind, keyNumber: record.keyNumber },
      ),
    ];
  });
}

// What the drafts page reads, as the role reads it: a read it doesn't make is left out.
export interface DraftReads {
  people: PeopleData | undefined;
  lists: List[] | undefined;
  releases: ReleaseStreams | undefined;
  plan: ProjectPlan | undefined;
  choices: PlanChoices | undefined;
  settings: PlanningSettingsShown | undefined;
  teams: FeatureTeam[] | undefined;
  chartPeople: OrgChartPerson[] | undefined;
  allocations: Allocations | undefined;
  approves: readonly DecidedKind[];
  permissions: readonly Permission[];
}

// What deciding drafts checks them against: the lists, and the columns, people and plan's records
// they may use.
export interface DraftedData {
  lists: List[];
  columns: Columns;
}

const noPeople: PeopleData = { people: [], fields: [], order: [] };

export const fieldsRead = (
  read: Pick<DraftReads, "people" | "plan" | "releases">,
) => [
  ...(read.people ?? noPeople).fields,
  ...columnsRead(read).flatMap(({ columns }) => columns.fields),
];

// The columns added to every table other than People that was read.
const columnsRead = ({
  plan,
  releases,
}: Pick<DraftReads, "plan" | "releases">) => [
  ...(plan === undefined ? [] : planColumnsByTable(plan)),
  ...(releases === undefined ? [] : columnsWithReleases(releases)),
];

// Newest first, and those with no time recorded last.
const newestFirst = (a: Entry, b: Entry) =>
  (b.madeAt ?? "").localeCompare(a.madeAt ?? "");

// Every draft read, newest first: the user's private changes, and every published draft as everyone
// else sees it, so none names a record by the user's private change. A published draft under a
// private change has a key of its own.
export function entriesOf(
  read: DraftReads,
  now: string,
  asOthersSee: () => DraftReads = () => readsAsShared(read),
): Entry[] {
  const own = entriesFrom(read, now);
  const privateKeys = new Set(
    own.filter((one) => one.unpublished).map(({ key }) => key),
  );
  if (privateKeys.size === 0) return own;
  const everyone = entriesFrom(asOthersSee(), now).filter(
    (one) => !one.unpublished,
  );
  const publishedByKey = new Map(everyone.map((one) => [one.key, one]));
  const published = everyone.map((one) =>
    privateKeys.has(one.key) ? { ...one, key: `shared ${one.key}` } : one,
  );
  // A change taking back the published draft changes nothing itself, so it names what goes, or each
  // value it sets back.
  const mine = own
    .filter((one) => one.unpublished)
    .map((one) => {
      if (one.takesBack !== true) return one;
      const going = publishedByKey.get(one.key);
      const details = going?.details ?? [];
      if (!one.setsBack) return { ...one, details };
      const back = going?.setBackDetails ?? details.map(setBackPhrase);
      return { ...one, details: back };
    });
  return [...mine, ...published].sort(newestFirst);
}

function entriesFrom(read: DraftReads, now: string): Entry[] {
  const peopleData = read.people ?? noPeople;
  const listsData = read.lists ?? [];
  const { plan: planData, settings: settingsData, releases } = read;
  const streams = releases?.streams ?? [];
  // Every table's records a Record column of People or the plan may link to, from what was read.
  const linked = linkableFrom(
    tablesLinked([
      ...peopleData.fields,
      ...(planData === undefined ? [] : allPlanColumns(planData).fields),
    ]),
    {
      people: peopleData.people,
      hiresFilled: peopleData.hiresFilled,
      lists: listsData,
      plan: planData,
      streams,
      teams: read.teams,
    },
    now,
  );
  return [
    ...personEntries(peopleData, listsData, linked, now),
    ...columnEntries(peopleData, listsData),
    ...listEntries(listsData),
    ...(releases === undefined ? [] : recordEntries(releases)),
    ...(read.teams === undefined || read.chartPeople === undefined
      ? []
      : teamEntries(read.teams, read.chartPeople)),
    ...columnsRead(read).flatMap(({ table, columns }) =>
      columnEntries(
        columns,
        columns.lists,
        // The table is always one of the fixed tables.
        // eslint-disable-next-line security/detect-object-injection
        (name) => `${name} on ${columnTablePolicies[table].name}`,
        table,
      ),
    ),
    ...(planData === undefined || read.choices === undefined
      ? []
      : planEntries(planData, read.choices, streams, linked)),
    ...(settingsData === undefined ? [] : settingsEntries(settingsData)),
    ...(read.allocations === undefined
      ? []
      : allocationEntries(
          namedAllocations(read.allocations, peopleData, listsData),
        )),
  ].sort(newestFirst);
}

// What deciding the drafts read checks them against.
export function draftedOf(read: DraftReads): DraftedData {
  const peopleData = read.people ?? noPeople;
  const streams = read.releases?.streams ?? [];
  const planData = read.plan;
  const lists = read.lists ?? [];
  return {
    lists,
    columns: {
      fields: fieldsRead(read),
      people: peopleData.people,
      records: [
        ...recordNodes(streams),
        ...(planData === undefined ? [] : planNodes(planData, streams)),
        ...settingsNodes(read.settings),
        ...(read.allocations === undefined
          ? []
          : namedAllocations(read.allocations, peopleData, lists).map(
              ({ allocation, name }) => allocationNode(allocation, name),
            )),
      ],
      featureTeams: read.teams,
    },
  };
}
