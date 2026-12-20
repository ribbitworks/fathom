// SPDX-License-Identifier: Apache-2.0

// The words a lookup shows of each record its Record column links to: the linked table's columns,
// made by the builders its own page uses, worded as its cells show them.

import {
  type EffortConversions,
  type FeatureTeam,
  type Field,
  featureTeamColumnNames,
  type LinkedTable,
  linkedTableSchema,
  type List,
  type Person,
  type PlanChoices,
  type PlanTable,
  planColumnsIn,
  type ProjectPlan,
  type ReleaseStreams,
  type Show,
} from "@fathom/shared";
import { activitiesColumnKey } from "./activity-list.tsx";
import { activityColumns } from "./activity-table.tsx";
import type { AddedColumns, LinkableRecords } from "./added-columns.ts";
import { shown } from "./grid-columns.tsx";
import { featureColumns } from "./feature-table.tsx";
import { liveTeam, teamPersonNamer } from "./feature-teams.ts";
import {
  filledHires,
  type LinkedReads,
  planLinkable,
} from "./linkable-records.ts";
import { shownSchema } from "./live-records.ts";
import {
  cellDraft,
  changedBy,
  markedFor,
  markingDraftOf,
} from "./grid-drafts.ts";
import type { LinkedDraft, LookupTexts, LookupWords } from "./lookup-cells.ts";
import type { PeopleData } from "./people.ts";
import { columnsFor } from "./people-grid.tsx";
import { comingMarkedOnNextChange } from "./next-change-column.tsx";
import { livePeople } from "./people-live.ts";
import { isHire } from "./people-rows.ts";
import { planChoicesAsShown } from "./plan-choices-shown.ts";
import { planRenamings } from "./plan-renamings.ts";
import { livePlanRecords, planRecordsAsShown } from "./plan-table.tsx";
import {
  customerColumns,
  milestoneColumns,
  projectColumns,
  proposalColumns,
} from "./project-grids.tsx";
import {
  allMilestones,
  type PlanRecord,
  type TableChoices,
} from "./projects.ts";
import {
  liveRows as liveReleaseRows,
  type ReleaseRow,
  releaseColumns,
  releaseRows,
} from "./release-table.tsx";
import {
  featuresColumnKey,
  plannedFeatures,
  readOnlyAdded,
} from "./release-tabs.ts";
import {
  liveRows as liveStreamRows,
  type StreamRow,
  streamColumns,
  streamRows,
} from "./stream-table.tsx";
import type { GridRecord } from "./record-table.ts";
import { type TableColumn, valueOrStandIn } from "./table-view.ts";
import { type ColumnSpot, marksTimeline, spotsOf } from "./timeline-spots.ts";

// What a page has read that a lookup's linked table is worded from, each left out until read.
export interface LookupReads extends LinkedReads {
  peopleColumns?: Pick<PeopleData, "fields" | "order"> | undefined;
  plan?: ProjectPlan | undefined;
  picks?: PlanChoices | undefined;
  streamColumns?:
    Pick<ReleaseStreams, "releaseColumns" | "scheduleColumns"> | undefined;
  conversions?: EffortConversions | undefined;
}

export type LookupRead =
  "people" | "lists" | "plan" | "picks" | "streams" | "teams";

// The words of a linked table's column, by its key or identifier.
type ColumnWords = (shows: string) => LookupWords;

const noWords: LookupWords = () => "";

// A column as much as is needed to find the draft that changes its value.
interface DraftedColumn<Rec> {
  key: string;
  changesWith?: readonly string[] | undefined;
  keepsLive?: ((record: Rec) => boolean) | undefined;
  changedElsewhere?: ((record: Rec) => LinkedDraft | undefined) | undefined;
}

// The draft that changes a record's value in a column, its own or another record's, and who made
// it.
const draftIn = <Rec extends GridRecord>(
  record: Rec,
  column: DraftedColumn<Rec>,
): LinkedDraft | undefined => {
  const marks = markedFor(column, record);
  const marking = markingDraftOf(record, marks);
  const draft = cellDraft(marking, marks);
  return draft === undefined
    ? column.changedElsewhere?.(record)
    : { draft, by: changedBy(marking, marks) };
};

const drafted = (record: GridRecord) =>
  record.draft !== undefined || (record.cellDrafts?.size ?? 0) > 0;

// Each record's words, its value and where it falls on a timeline where those are given, and the draft
// of each that changes the column where drafts are given and any record has one or the column can be
// changed elsewhere, words and drafts found once, since a cell asks again on every draw.
function wordsOf<Rec extends GridRecord>(
  byId: ReadonlyMap<string, Rec>,
  columns: ReadonlyMap<string, (record: Rec) => string>,
  draftedColumns?: ReadonlyMap<string, DraftedColumn<Rec>>,
  values?: ReadonlyMap<string, (record: Rec) => unknown>,
  spots?: ReadonlyMap<string, (record: Rec) => readonly ColumnSpot[]>,
): ColumnWords {
  const anyDrafted =
    draftedColumns !== undefined && [...byId.values()].some(drafted);
  return (shows) => {
    const worded = columns.get(shows);
    if (worded === undefined) return noWords;
    const made = new Map<string, string>();
    const words = (id: string) => {
      const known = made.get(id);
      if (known !== undefined) return known;
      const record = byId.get(id);
      const recordWords = record === undefined ? "" : worded(record);
      made.set(id, recordWords);
      return recordWords;
    };
    const valued = values?.get(shows);
    if (valued !== undefined) {
      Object.assign(words, {
        cellValue: (id: string) => {
          const record = byId.get(id);
          return record === undefined ? undefined : valued(record);
        },
      });
    }
    const spotted = spots?.get(shows);
    if (spotted !== undefined) {
      Object.assign(words, {
        spots: (id: string) => {
          const record = byId.get(id);
          return record === undefined ? [] : spotted(record);
        },
      });
    }
    const column = draftedColumns?.get(shows);
    if (
      column === undefined ||
      (!anyDrafted && column.changedElsewhere === undefined)
    ) {
      return words;
    }
    const found = new Map<string, LinkedDraft | undefined>();
    return Object.assign(words, {
      draftOf: (id: string) => {
        if (found.has(id)) return found.get(id);
        const record = byId.get(id);
        const draft =
          record === undefined ? undefined : draftIn(record, column);
        found.set(id, draft);
        return draft;
      },
    });
  };
}

const byIdOf = <Rec extends { id: string }>(
  records: readonly Rec[],
): [string, Rec][] => records.map((record) => [record.id, record]);

// What a linked table's words are made from once: the reads, the view and the day.
interface Context {
  reads: LookupReads;
  show: Show;
  day: string;
  planChoices: () => TableChoices | undefined;
}

// A column of a linked table's grid, as much as is needed to word its cells.
type WordedColumn<Rec> = Parameters<typeof shown>[0] &
  Pick<
    TableColumn<Rec>,
    "key" | "kind" | "value" | "standIn" | "filledIn" | "spots"
  > & {
    changesWith?: readonly string[] | undefined;
    changedElsewhere?: ((record: Rec) => LinkedDraft | undefined) | undefined;
  };

// A lookup never shows a Record column, so the linked tables' own Record columns name nothing.
const noLinks: LinkableRecords = {};

// A table's records and columns as its own page's grid makes them: under Live only, every record
// as it is live, with the columns as they are live.
interface Grid<Rec> {
  records: readonly Rec[];
  added: Pick<AddedColumns, "fields" | "lists" | "order">;
  columnsFor: (
    fields: readonly Field[],
    lists: readonly List[],
    order: readonly string[],
    records: readonly Rec[],
    asLive?: boolean,
  ) => readonly WordedColumn<Rec>[];
  liveRecords: (records: readonly Rec[]) => Rec[];
}

function gridWords<Rec extends GridRecord>(
  grid: Grid<Rec>,
  show: Show,
  identified: (records: readonly Rec[]) => [string, Rec][] = byIdOf,
): ColumnWords {
  const asLive = show === "live";
  const { fields, lists } = shownSchema(
    show,
    grid.added.fields,
    grid.added.lists,
  );
  const records = asLive ? grid.liveRecords(grid.records) : grid.records;
  const columns = grid.columnsFor(
    fields,
    lists,
    grid.added.order,
    records,
    asLive,
  );
  return wordsOf(
    new Map(identified(records)),
    new Map(
      columns.map((column) => [
        column.key,
        (record: Rec) => shown(column, valueOrStandIn(column, record)),
      ]),
    ),
    // Live, no record has a draft.
    asLive ? undefined : new Map(columns.map((column) => [column.key, column])),
    new Map(
      columns.map((column) => [
        column.key,
        (record: Rec) => column.value(record),
      ]),
    ),
    new Map(
      columns
        .filter(marksTimeline)
        .map((column) => [
          column.key,
          (record: Rec) => spotsOf(column, record),
        ]),
    ),
  );
}

interface LookedUp {
  reads: readonly LookupRead[];
  // The read that holds the columns added to the table, none for a table that takes none.
  columnsRead: LookupRead | undefined;
  // The columns worded from the plan, which is read only for a lookup showing one of them.
  planShows?: readonly string[];
  fields: (reads: LookupReads) => readonly Field[] | undefined;
  words: (context: Context) => ColumnWords | undefined;
}

const peopleTable = (
  identified: (
    people: readonly Person[],
    hiresFilled: LookupReads["hiresFilled"],
  ) => [string, Person][],
): LookedUp => ({
  reads: ["people", "lists"],
  columnsRead: "people",
  fields: ({ peopleColumns }) => peopleColumns?.fields,
  words: ({ reads, show }) => {
    const { people, peopleColumns, lists, hiresFilled, conversions } = reads;
    if (
      people === undefined ||
      peopleColumns === undefined ||
      lists === undefined
    ) {
      return undefined;
    }
    return gridWords(
      {
        records: people,
        added: { ...peopleColumns, lists },
        // The server sends only the dates the reader sees.
        // A lookup shows today's value, which a draft planning a coming one leaves as it is.
        columnsFor: (fields, shownLists, order, records) =>
          columnsFor(fields, shownLists, order, true, records, {
            linked: noLinks,
            effortConversions: conversions,
          }).map(comingMarkedOnNextChange),
        liveRecords: livePeople,
      },
      show,
      (records) => identified(records, hiresFilled),
    );
  },
});

// A filled planned hire is worded as the person who filled it, as a link to it names them.
const hiresWithFilled = (
  people: readonly Person[],
  hiresFilled: LookupReads["hiresFilled"],
): [string, Person][] => [
  ...byIdOf(people.filter(isHire)),
  ...filledHires(people, hiresFilled),
];

const planTable = <Rec extends PlanRecord>(
  table: PlanTable,
  recordsOf: (plan: ProjectPlan) => readonly Rec[],
  columns: (
    choices: TableChoices,
    shown: AddedColumns,
  ) => readonly WordedColumn<Rec>[],
): LookedUp => ({
  reads: ["plan", "picks", "streams"],
  columnsRead: "plan",
  fields: ({ plan }) =>
    plan === undefined ? undefined : planColumnsIn(plan, table).fields,
  words: ({ reads: { plan }, show, planChoices }) => {
    const choices = planChoices();
    if (plan === undefined || choices === undefined) return undefined;
    return gridWords(
      {
        records: recordsOf(plan),
        added: planColumnsIn(plan, table),
        columnsFor: (fields, lists, order) =>
          columns(choices, {
            fields,
            lists,
            order,
            linkable: planLinkable(choices),
          }),
        liveRecords: livePlanRecords,
      },
      show,
    );
  },
});

// The Features and Activities columns of releases and schedules, where the plan is read.
const plannedOf = (plan: ProjectPlan | undefined, show: Show) =>
  plan === undefined
    ? { planned: undefined, activities: undefined }
    : {
        planned: plannedFeatures(plan.features),
        activities: planRecordsAsShown(show, plan.activities),
      };

const teamWords: Readonly<
  Record<keyof typeof featureTeamColumnNames, (team: FeatureTeam) => string>
> = {
  name: (team) => team.name,
  leadId: (team) =>
    team.leadId === null ? "" : teamPersonNamer(team, [])(team.leadId),
};

// How each linked table is worded, which the compiler checks every table has.
const lookedUp: Readonly<Record<LinkedTable, LookedUp>> = {
  people: peopleTable((people) =>
    byIdOf(people.filter((person) => !isHire(person))),
  ),
  planned_hires: peopleTable(hiresWithFilled),
  features: planTable(
    "features",
    (plan) => plan.features,
    (choices, shown) => featureColumns(choices, { shown }),
  ),
  activities: planTable(
    "activities",
    (plan) => plan.activities,
    (choices, shown) => activityColumns(choices, { shown }),
  ),
  projects: planTable("projects", (plan) => plan.projects, projectColumns),
  proposals: planTable(
    "proposals",
    (plan) => plan.proposals,
    (choices, shown) => proposalColumns(choices, undefined, shown),
  ),
  // The server sends features only to those who see them.
  customers: planTable(
    "customers",
    (plan) => plan.customers,
    (choices, shown) => customerColumns(choices, true, shown),
  ),
  milestones: planTable("milestones", allMilestones, (choices, shown) =>
    milestoneColumns(choices, undefined, shown),
  ),
  releases: {
    reads: ["streams"],
    columnsRead: "streams",
    planShows: [featuresColumnKey, activitiesColumnKey],
    fields: ({ streamColumns: added }) => added?.releaseColumns.fields,
    words: ({ reads: { streams, streamColumns: added, plan }, show, day }) => {
      if (streams === undefined || added === undefined) {
        return undefined;
      }
      const { planned, activities } = plannedOf(plan, show);
      return gridWords(
        {
          records: releaseRows(streams, show, day),
          added: added.releaseColumns,
          columnsFor: (fields, lists, order, records) => [
            ...releaseColumns(streams, records, planned, activities),
            ...readOnlyAdded<ReleaseRow>({
              fields,
              lists,
              order,
              linkable: noLinks,
            }),
          ],
          liveRecords: (rows) => liveReleaseRows(rows, day),
        },
        show,
      );
    },
  },
  schedules: {
    reads: ["streams"],
    columnsRead: "streams",
    planShows: [featuresColumnKey],
    fields: ({ streamColumns: added }) => added?.scheduleColumns.fields,
    words: ({ reads: { streams, streamColumns: added, plan }, show, day }) =>
      streams === undefined || added === undefined
        ? undefined
        : gridWords(
            {
              records: streamRows(streams, show, day),
              added: added.scheduleColumns,
              columnsFor: (fields, lists, order, records) => [
                ...streamColumns(day, records, plannedOf(plan, show).planned),
                ...readOnlyAdded<StreamRow>({
                  fields,
                  lists,
                  order,
                  linkable: noLinks,
                }),
              ],
              liveRecords: (rows) => liveStreamRows(rows, streams, day),
            },
            show,
          ),
  },
  feature_teams: {
    reads: ["teams"],
    columnsRead: undefined,
    fields: () => undefined,
    words: ({ reads: { teams }, show }) =>
      teams === undefined
        ? undefined
        : wordsOf(
            new Map(
              byIdOf(
                show === "live"
                  ? teams.flatMap((team) => liveTeam(team) ?? [])
                  : teams,
              ),
            ),
            new Map(Object.entries(teamWords)),
            show === "live"
              ? undefined
              : new Map(Object.keys(teamWords).map((key) => [key, { key }])),
          ),
  },
};

// The table is always one of the fixed linked tables.
// eslint-disable-next-line security/detect-object-injection
const lookedUpOf = (table: LinkedTable): LookedUp => lookedUp[table];

// The reads a lookup of a table needs to word the column it shows.
export const lookupReadsOf = (
  table: LinkedTable,
  shows: string | null | undefined,
): readonly LookupRead[] => {
  const { reads, planShows = [] } = lookedUpOf(table);
  return shows != null && planShows.includes(shows)
    ? [...reads, "plan"]
    : reads;
};

// The read holding the columns added to a table, none for a table that takes none.
export const columnsReadOf = (table: LinkedTable): LookupRead | undefined =>
  lookedUpOf(table).columnsRead;

// The tables the lookups among the columns show a column of, in a fixed order.
export const tablesLookedUp = (
  fields: readonly Pick<Field, "type" | "linkedTable">[],
): LinkedTable[] =>
  linkedTableSchema.options.filter((table) =>
    fields.some(
      ({ type, linkedTable }) => type === "lookup" && linkedTable === table,
    ),
  );

// The columns added to the tables given, of those read, so a page knows whether any is an Effort
// column, which needs the conversions to be worded in its unit.
export const fieldsLookedUp = (
  tables: readonly LinkedTable[],
  reads: LookupReads,
): Field[] => tables.flatMap((table) => lookedUpOf(table).fields(reads) ?? []);

const once = <Made>(make: () => Made): (() => Made) => {
  let made: { value: Made } | undefined;
  return () => {
    made ??= { value: make() };
    return made.value;
  };
};

// The plan's choices as a plan page's view makes them. The server sends activities only to those
// who see them.
const planChoicesOf = (
  { plan, picks, streams, conversions }: LookupReads,
  show: Show,
): TableChoices | undefined =>
  plan === undefined || picks === undefined || streams === undefined
    ? undefined
    : {
        ...planChoicesAsShown(
          {
            plan,
            picks,
            streams,
            effort: conversions,
            renamings: planRenamings(plan, streams),
            withActivities: true,
          },
          show,
        ),
        linked: noLinks,
      };

// The words of each linked table read in one view, each table's columns made once, when first asked
// for, and none for a table not read.
function viewTexts(reads: LookupReads, show: Show, day: string) {
  const context: Context = {
    reads,
    show,
    day,
    planChoices: once(() => planChoicesOf(reads, show)),
  };
  const made = new Map<LinkedTable, ColumnWords | undefined>();
  return (table: LinkedTable, shows: string) => {
    // A column worded from the plan has no words until the plan is read, rather than empty ones.
    if (
      reads.plan === undefined &&
      (lookedUpOf(table).planShows ?? []).includes(shows)
    ) {
      return undefined;
    }
    if (!made.has(table)) made.set(table, lookedUpOf(table).words(context));
    return made.get(table)?.(shows);
  };
}

// The words a lookup shows of each linked table read, as the view shows them, or as they are live
// for a live row.
export function lookupTextsFrom(
  reads: LookupReads,
  show: Show,
  day: string,
): LookupTexts {
  const asShown = viewTexts(reads, show, day);
  const live = show === "live" ? asShown : viewTexts(reads, "live", day);
  return (table, shows, asLive = false) =>
    (asLive ? live : asShown)(table, shows);
}
