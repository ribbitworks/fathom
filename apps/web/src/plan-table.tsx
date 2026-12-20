// SPDX-License-Identifier: Apache-2.0

// What the plan's tables share: their columns, the words for their records, and the table itself.

import {
  type Choice,
  type Customer,
  activityColumnKeys,
  allocatedRefusal,
  customerColumnKeys,
  milestoneColumnKeys,
  draftRemoves,
  featureColumnKeys,
  type Meaning,
  namingFields,
  planColumnNames,
  type PlanTable,
  type Project,
  projectLengths,
  type Proposal,
  projectColumnKeys,
  proposalColumnKeys,
  type RecordKeyOf,
  removalRejected,
  removedWhenApplied,
  type Show,
} from "@fathom/shared";
import { Fragment, type ReactNode } from "react";
import {
  type AddedColumns,
  addedColumnsOf,
  cellRequest,
} from "./added-columns.ts";
import { type CellChange, cellKinds } from "./cell-kinds.tsx";
import type { DraftField } from "./draft-details.tsx";
import { noDrafts, sameValue } from "./drafts.ts";
import { choice, offered } from "./lists.ts";
import {
  isPlanned,
  type PlanRecord,
  type PlanRecordKind,
  type PlanTab,
  identifiedLabel,
} from "./projects.ts";
import {
  type Identified,
  type IdentifiedChoice,
  renamedFrom,
  recordNamedIn,
} from "./identified.ts";
import { RecordName } from "./record-details.tsx";
import { andOthers } from "./numbers.ts";
import { tipAttribute } from "./table-tips.tsx";
import {
  type DraftedPart,
  changedPartClass,
  DraftedPartItem,
  partShownIn,
  useDraftView,
} from "./status-mark.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import { changedIn, type Renaming } from "./grid-drafts.ts";
import { liveRecordsOf, recordsAsShown } from "./live-records.ts";
import {
  type Column,
  type ColumnGroup,
  type GridRecord,
  inGroupOrder,
  type NamingPart,
  noRecordProblem,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

// A change to one or more of a record's fields, by name.
export type PlanChange = Record<string, unknown>;

// A project's dates come from its milestones, so drafts of those change them without a draft of
// the project.
const withLiveDates = <Rec extends PlanRecord>(record: Rec): Rec =>
  "liveDates" in record && record.liveDates !== undefined
    ? { ...record, dates: record.liveDates }
    : record;

// What a record's draft names that is its own, rather than an added column's.
const ownDetailKeys: readonly string[] = [
  ...new Set([
    ...featureColumnKeys,
    ...activityColumnKeys,
    "startStreamId",
    "targetStreamId",
    ...customerColumnKeys,
    ...milestoneColumnKeys,
    ...projectColumnKeys,
    ...proposalColumnKeys,
    "removalReasons",
  ]),
];

// Planned work is staffed as allocations are live.
const withLiveStaffing = <Rec extends PlanRecord>(record: Rec): Rec =>
  isPlanned(record) ? { ...record, staffed: record.staffedLive } : record;

// Records as they are live, without drafts: those only drafted to be added are left out, and each
// field a draft changes, an added column's too, has its live value back.
export function livePlanRecords<Rec extends PlanRecord>(
  records: readonly Rec[],
): Rec[] {
  return liveRecordsOf(records.map(withLiveDates), ownDetailKeys).map(
    withLiveStaffing,
  );
}

// Records with their own drafts undone, keeping what other records' drafts change: a project's dates
// as its milestones' drafts move them, and planned work as its allocations' drafts staff it.
export const takenBackPlanRecords = <Rec extends PlanRecord>(
  records: readonly Rec[],
): Rec[] => liveRecordsOf(records, ownDetailKeys);

export const planRecordsAsShown = <Rec extends PlanRecord>(
  show: Show,
  records: readonly Rec[],
): Rec[] =>
  recordsAsShown(show, records, livePlanRecords, takenBackPlanRecords);

// A table's columns: its own in its details' groups' order, then those added to it in the order the
// server keeps.
export function inGroupsThenAdded<Rec extends PlanRecord>(
  builtIn: readonly Column<Rec, PlanChange>[],
  groups: readonly ColumnGroup[],
  added: AddedColumns,
): Column<Rec, PlanChange>[] {
  return [
    ...inGroupOrder(builtIn, groups),
    ...addedColumnsOf<Rec, CellChange>(added),
  ];
}

// The request a new row of a table taking added columns makes, from the changes its columns' values
// save.
export const valuedRequest = (changes: PlanChange[]): PlanChange => ({
  ...merged(changes),
  ...cellRequest(changes),
});

type Kinds =
  "text" | "date" | "month" | "number" | "choice" | "link" | "note" | "flag";

// What each tab's records are called.
const recordWords: Readonly<
  Record<PlanTab, { label: string; one: string; noun: string }>
> = {
  projects: { label: "Projects", one: "project", noun: "projects" },
  proposals: { label: "Proposals", one: "proposal", noun: "proposals" },
  customers: { label: "Customers", one: "customer", noun: "customers" },
  milestones: { label: "Milestones", one: "milestone", noun: "milestones" },
  features: { label: "Features", one: "feature", noun: "features" },
  activities: { label: "Activities", one: "activity", noun: "activities" },
};

export const wordsOf = (tab: PlanTab) =>
  // The tab is always one of the fixed tabs.
  // eslint-disable-next-line security/detect-object-injection
  recordWords[tab];

// A column reading one of a record's fields, and saving it under the same name.
export function field<Rec extends PlanRecord>(
  key: string,
  label: string,
  kind: Kinds,
  {
    required = false,
    multiple = false,
    choices = [],
    ...others
  }: {
    required?: boolean;
    choices?: Choice[];
    multiple?: boolean;
    maxLength?: number;
    readOnly?: boolean;
    emptyLabel?: string;
  } = {},
): Column<Rec, PlanChange> {
  return fieldColumn<Rec, PlanChange>(key, kind, {
    label,
    required,
    multiple,
    choices,
    ...others,
  });
}

// Records offered by their ID, if they have one, then their name, so similar names are told apart.
// One drafted to be removed is retired, unless its removal was rejected, as it then stays; a column
// whose link is kept on the record offered says otherwise, as linking changes that record's draft.
export const identified = (
  records: readonly Identified[],
  retired: (record: Identified) => boolean = removedWhenApplied,
): IdentifiedChoice[] =>
  records.map((record) => ({
    ...choice(record.id, identifiedLabel(record), retired(record)),
    record,
  }));

// Why a record can't be removed while others name it, naming the first that does and counting the
// others, as the server refuses its removal.
export function removeTurnedOffBy(
  namers: readonly Identified[],
  one: string,
): string | undefined {
  const [first, ...others] = namers;
  if (first === undefined) return undefined;
  return others.length === 0
    ? `${identifiedLabel(first)} names this ${one}.`
    : `${identifiedLabel(first)} ${andOthers(others.length)} name this ${one}.`;
}

const allocatedWords = (one: string): string =>
  allocatedRefusal(`This ${one}`, one);

// Why a feature or activity can't be removed: its allocations first, as the server checks them
// first, then the records naming it. Being staffed, an allocation giving it a month, stands for
// having allocations, which the plan doesn't send.
export const workRemoveTurnedOff = (
  work: { staffed: boolean },
  one: string,
  namers: readonly Identified[] = [],
): string | undefined =>
  work.staffed ? allocatedWords(one) : removeTurnedOffBy(namers, one);

// Why a project can't be removed while milestones of its whose removal was rejected stay, naming
// the first and counting the rest.
export function keptMilestonesReason(
  milestones: readonly Identified[],
): string | undefined {
  const [first, ...others] = milestones.filter(removalRejected);
  if (first === undefined) return undefined;
  return others.length === 0
    ? `An Approver kept the milestone ${first.name}.`
    : `An Approver kept the milestone ${first.name} ${andOthers(others.length)}.`;
}

// A new row is of its own kind, so what is set only on a saved record, such as a milestone's
// project, can be told apart.
export const newKind = "new";
export const savedKind = "saved";

// What a record's draft changes, field by field, with each value as the table shows it, the value
// before in the column's own words where it has them, such as a release renamed, which keeps its
// identifier. A field whose value and words are the same either way, such as the next release where
// its colour alone changed, says nothing, so is left out. A record added names each value it is
// added with but its name, which names the record already.
export function draftFieldsOf<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  record: Rec,
  draft: NonNullable<Rec["draft"]>,
): DraftField[] {
  const adding = draft.action === "created";
  if (draft.action !== "changed" && !adding) return [];
  const words = (column: Column<Rec, Change>, value: CellValue) =>
    cellKinds[column.kind].inDetail(column, value);
  return columns
    .filter(
      ({ key }) =>
        draft.changed.includes(key) && !(adding && namingFields.has(key)),
    )
    .flatMap((column) => {
      const before = column.live(draft);
      const after = column.value(record);
      const field = {
        field: column.label,
        oldValue: adding
          ? null
          : (column.liveWords?.(record) ?? words(column, before)),
        newValue: words(column, after),
        ...column.changeMark?.(record, draft),
      };
      return sameValue(before, after) &&
        (adding || sameValue(field.oldValue, field.newValue))
        ? []
        : [{ key: column.key, field }];
    });
}

// What an export of each kind's table is recorded as, so its added columns' classes are checked.
const exportedAs: Readonly<Record<PlanRecordKind, { recordedAs: PlanTable }>> =
  {
    customer: { recordedAs: "customers" },
    project: { recordedAs: "projects" },
    proposal: { recordedAs: "proposals" },
    milestone: { recordedAs: "milestones" },
    feature: { recordedAs: "features" },
    activity: { recordedAs: "activities" },
  };

const drafts = (type: PlanRecordKind) => (ids: string[]) => ({
  ...noDrafts(),
  records: ids.map((id) => ({ type, id })),
});

// Made once for each kind, so a table's Key column is made again only when its records change.
const planKeyOf: Readonly<
  Record<PlanRecordKind, (record: PlanRecord) => RecordKeyOf>
> = {
  customer: ({ keyNumber }) => ({ kind: "customer", keyNumber }),
  project: ({ keyNumber }) => ({ kind: "project", keyNumber }),
  proposal: ({ keyNumber }) => ({ kind: "proposal", keyNumber }),
  milestone: ({ keyNumber }) => ({ kind: "milestone", keyNumber }),
  feature: ({ keyNumber }) => ({ kind: "feature", keyNumber }),
  activity: ({ keyNumber }) => ({ kind: "activity", keyNumber }),
};

// A table's choices as they are live, for the columns of records as they are live.
export const choicesAs = <Choices extends { live?: Choices | undefined }>(
  choices: Choices,
  asLive: boolean | undefined,
): Choices => (asLive === true ? (choices.live ?? choices) : choices);

export function planTable<Rec extends PlanRecord, Request>({
  type,
  label,
  one,
  noun,
  columns,
  request,
  menuItems,
  showDetails,
  removeTurnedOff,
  renamings,
  kinds,
  groupings,
  nameOf = (record) => (record as { name: string }).name,
  recordProblem = noRecordProblem,
}: {
  type: PlanRecordKind;
  label: string;
  one: string;
  noun: string;
  columns: (shown: AddedColumns, asLive?: boolean) => Column<Rec, PlanChange>[];
  request: (changes: PlanChange[]) => Request;
  menuItems?: RecordTable<Rec, PlanChange, Request>["menuItems"];
  showDetails?: ((record: Rec) => void) | undefined;
  removeTurnedOff?: (record: Rec) => string | undefined;
  renamings?: ReadonlyMap<string, Renaming> | undefined;
  kinds?: readonly string[];
  groupings?: readonly RowGrouping<Rec>[];
  nameOf?: (record: Rec) => string;
  recordProblem?: RecordTable<Rec, PlanChange, Request>["recordProblem"];
}): RecordTable<Rec, PlanChange, Request> {
  return {
    label,
    one,
    noun,
    renamings,
    // The plan's records are General, and so are the columns added to its tables, so exporting them
    // asks nothing; each table is named for recording all the same, so no classified column escapes
    // it.
    // The kind is always one of the fixed kinds above.
    // eslint-disable-next-line security/detect-object-injection
    exported: exportedAs[type],
    ...(kinds === undefined ? {} : { kinds, kindOf: () => savedKind }),
    ...(groupings === undefined ? {} : { groupings }),
    newRowLabel: () => `New ${one}`,
    removeLabel: () => `Remove ${one}`,
    nameOf,
    nameColumn: "name",
    columnsFor: (fields, lists, order, _records, asLive) =>
      columns({ fields, lists, order }, asLive),
    liveRecords: livePlanRecords,
    takenBackRecords: takenBackPlanRecords,
    draftFields: (record, draft, fields, lists) =>
      draftFieldsOf(columns({ fields, lists, order: [] }), record, draft),
    recordProblem,
    request: (changes) => request(changes),
    drafts: drafts(type),
    ...(menuItems === undefined ? {} : { menuItems }),
    ...(showDetails === undefined ? {} : { showDetails }),
    ...(removeTurnedOff === undefined ? {} : { removeTurnedOff }),
    // The kind is always one of the plan's kinds.
    // eslint-disable-next-line security/detect-object-injection
    keyOf: planKeyOf[type],
  };
}

export const merged = (changes: PlanChange[]): PlanChange =>
  Object.assign({}, ...changes) as PlanChange;

export const nameColumn = <Rec extends PlanRecord>(): Column<Rec, PlanChange> =>
  field<Rec>("name", planColumnNames.name, "text", {
    required: true,
    maxLength: projectLengths.name,
  });

export const idColumn = <Rec extends PlanRecord>(label: string) =>
  field<Rec>("externalId", label, "text", {
    maxLength: projectLengths.externalId,
  });

export const ownerColumn = <Rec extends PlanRecord>(people: Choice[]) =>
  field<Rec>("ownerId", planColumnNames.ownerId, "choice", {
    choices: people,
    emptyLabel: "No owner",
  });

export const customersColumn = <Rec extends PlanRecord>(
  customers: readonly Customer[],
  drafted: readonly Rec[],
) =>
  listedColumn(
    field<Rec>("customerIds", planColumnNames.customerIds, "choice", {
      choices: identified(customers),
      multiple: true,
    }),
    customers,
    drafted,
  );

// Records in a cell, in the order given, each by its ID, dimmed, and its name, drawn as given. A
// long list is cut short, so its tip gives every one, one to a line.
function RecordNames({
  entries,
}: {
  entries: readonly { record: Identified; name: ReactNode }[];
}): ReactNode {
  return (
    <span
      {...{
        [tipAttribute]: entries
          .map(({ record }) => identifiedLabel(record))
          .join("\n"),
      }}
    >
      {entries.map(({ record, name }, index) => (
        <Fragment key={record.id}>
          {index > 0 && ", "}
          {name}
        </Fragment>
      ))}
    </span>
  );
}

// The records a cell names, in the order they are listed.
export function namesCell(records: readonly Identified[]) {
  return (ids: readonly string[]): ReactNode => {
    const picked = records.filter(({ id }) => ids.includes(id));
    return picked.length === 0 ? null : (
      <RecordNames
        entries={picked.map((record) => ({
          record,
          name: <RecordName record={record} />,
        }))}
      />
    );
  };
}

// A column choosing one project, offered, named in its cell and linked in details by its Project ID
// and name.
export function projectColumn<
  Rec extends PlanRecord & { projectId: string | null },
>(
  projects: readonly Identified[],
  options: { required?: boolean; emptyLabel?: string } = {},
): Column<Rec, PlanChange> {
  return {
    ...field<Rec>("projectId", planColumnNames.projectId, "choice", {
      ...options,
      choices: identified(projects),
    }),
    named: projects,
    content: ({ projectId }) =>
      projectId === null ? null : namesCell(projects)([projectId]),
  };
}

// A link field by which a project or proposal names other records: features or customers.
export type NamingLink = "featureIds" | "customerIds";

// The records a list holds, as drafted and as live, by whether a record as drafted or as live
// belongs in it: one a draft adds to the list, or that is only drafted to be added, adds it; one a
// draft takes from it, or removes, takes it away.
export function listParts<Rec extends PlanRecord>(
  records: readonly Rec[],
  holds: (record: Rec) => boolean,
): (NamingPart & { record: Rec })[] {
  return records.flatMap((record) => {
    const drafted = !draftRemoves(record) && holds(record);
    const liveRecord = livePlanRecords([record]).at(0);
    const live = liveRecord !== undefined && holds(liveRecord);
    if (!drafted && !live) return [];
    const part: DraftedPart | undefined =
      drafted === live ? undefined : drafted ? "added" : "removed";
    return [{ record, part, live, draft: record.draft }];
  });
}

// The projects or proposals naming a record through a link field, as drafted and as live.
export const namingParts = (
  records: readonly (Project | Proposal)[],
  link: NamingLink,
  id: string,
) =>
  // The link is one of two fixed field names.
  // eslint-disable-next-line security/detect-object-injection
  listParts(records, (record) => record[link].includes(id));

// The records in a list that a Draft view shows, those naming a row's record or those its own field
// lists. Each is named as the view names it, and one a draft renames is marked with that draft.
export const partsShown = (
  parts: readonly NamingPart[],
  show: Show,
): NamingPart[] =>
  parts
    .filter((part) => partShownIn(part, show))
    .map((part) => {
      const { record } = part;
      // The record's own draft, unless one already adds or takes it away.
      const renames =
        part.part === undefined && renamedFrom(record) !== undefined;
      return {
        ...part,
        record: recordNamedIn(record, show),
        ...(renames ? { part: "changed" as const, draft: record.draft } : {}),
      };
    });

// A record in a list, marked with the draft that adds it or takes it away, if any, as it is drafted,
// or as it is live.
export function NamerName({
  part,
  live,
  children,
}: {
  part: NamingPart;
  live: boolean;
  children: ReactNode;
}) {
  return (
    <DraftedPartItem
      draft={part.part === undefined ? undefined : part.draft}
      part={part.part}
      live={live}
    >
      {children}
    </DraftedPartItem>
  );
}

// The records in a list, each marked with the draft that adds it or takes it away, as the Draft view
// lists them, or as they are live in a Live row.
export function NamersCell({
  parts,
  asLive,
}: {
  parts: readonly NamingPart[];
  asLive: boolean;
}) {
  const show = useDraftView();
  const viewed = asLive ? "live" : show;
  const entries = partsShown(parts, viewed).map((part) => ({
    record: part.record,
    name: (
      <span className={changedPartClass(part.part, viewed)}>
        <NamerName part={part} live={viewed === "live"}>
          <RecordName record={part.record} />
        </NamerName>
      </span>
    ),
  }));
  return entries.length === 0 ? null : <RecordNames entries={entries} />;
}

// A column of records named by ID and name, several in one cell, in one line cut short with every
// name in its tip, as any table shows several records; read only where they are worked out.
export function recordsColumn<
  Rec extends GridRecord & { draft?: { live: object } | undefined },
  Change,
>(
  key: string,
  label: string,
  records: readonly Identified[],
  {
    namedBy,
    readOnly = false,
    retired,
  }: {
    // The records a row names, when they are not its own field.
    namedBy?: ((record: Rec) => string[]) | undefined;
    readOnly?: boolean;
    retired?: (record: Identified) => boolean;
  } = {},
): Column<Rec, Change> {
  const column = fieldColumn<Rec, Change>(key, "choice", {
    label,
    required: false,
    multiple: true,
    choices: identified(records, retired),
    readOnly,
  });
  const value = namedBy ?? ((record: Rec) => column.value(record) as string[]);
  const names = namesCell(records);
  return {
    ...column,
    value,
    content: (record) => names(value(record)),
  };
}

// A column of records a row's own field picks, such as a project's features.
export const pickedColumn = <Rec extends PlanRecord>(
  key: string,
  label: string,
  records: readonly Identified[],
  drafted: readonly Rec[],
): Column<Rec, PlanChange> =>
  listedColumn(
    recordsColumn<Rec, PlanChange>(key, label, records),
    records,
    drafted,
  );

// The records a row's own field lists, in the choices' order, as drafted and as live: one the row's
// draft adds is added, one it takes away is removed, each marked with that draft, and the rest
// unmarked. Given the row as drafted, whatever the view, so a Live view marks them too.
function listedParts<Rec extends PlanRecord>(
  column: Column<Rec, PlanChange>,
  records: readonly Identified[],
  drafted: Rec,
): NamingPart[] {
  const ids = column.value(drafted) as string[];
  const { draft } = drafted;
  const liveIds =
    draft?.action === "changed" && changedIn(draft, column)
      ? (column.live(draft) as string[])
      : ids;
  return records.flatMap((listed) => {
    const added = ids.includes(listed.id);
    const live = liveIds.includes(listed.id);
    if (!added && !live) return [];
    const part: DraftedPart | undefined =
      added === live ? undefined : added ? "added" : "removed";
    return [{ record: listed, part, live, draft }];
  });
}

// A column of records a row's own field lists, such as a project's customers, each marked with the
// row's draft where it adds or takes the record away, so the others aren't marked as changed and
// the value needs no Live line of its own. Given the rows with their drafts, whatever the view.
function listedColumn<Rec extends PlanRecord>(
  column: Column<Rec, PlanChange>,
  records: readonly Identified[],
  drafted: readonly Rec[],
): Column<Rec, PlanChange> {
  const parts = (record: Rec) =>
    listedParts(
      column,
      records,
      drafted.find(({ id }) => id === record.id) ?? record,
    );
  const cell = (asLive: boolean) => (record: Rec) => (
    <NamersCell parts={parts(record)} asLive={asLive} />
  );
  return {
    ...column,
    content: cell(false),
    liveContent: cell(true),
    marksParts: true,
    parts,
  };
}

const idsOf = (records: readonly { id: string }[]) =>
  records.map(({ id }) => id);

// A column of the projects or proposals naming a row's record through a link field, such as those
// needing a feature, as the records given show them, each marked with its own draft, so a change to
// it is a draft of each record added or taken away.
export function namersColumn<Rec extends PlanRecord>(
  key: string,
  label: string,
  records: readonly (Project | Proposal)[],
  // The same records with their drafts, whatever the view, to mark them.
  drafted: readonly (Project | Proposal)[],
  link: NamingLink,
): Column<Rec, PlanChange> {
  const cell = (asLive: boolean) => (record: Rec) => (
    <NamersCell parts={namingParts(drafted, link, record.id)} asLive={asLive} />
  );
  return {
    ...recordsColumn<Rec, PlanChange>(key, label, records, {
      // Linking changes the namer, so one whose removal was rejected is not offered.
      retired: draftRemoves,
      namedBy: (record) =>
        records
          // The link is always one of the fixed link fields.
          // eslint-disable-next-line security/detect-object-injection
          .filter((namer) => namer[link].includes(record.id))
          .map(({ id }) => id),
    }),
    content: cell(false),
    liveContent: cell(true),
    marksParts: true,
    parts: (record) => namingParts(drafted, link, record.id),
  };
}

// A column of records worked out from others, such as the features a customer gets, which is never
// changed itself.
export const workedOutColumn = <Rec extends PlanRecord>(
  key: string,
  label: string,
  records: readonly Identified[],
  recordsOf: (record: Rec) => readonly { id: string }[],
): Column<Rec, PlanChange> =>
  recordsColumn<Rec, PlanChange>(key, label, records, {
    namedBy: (record) => idsOf(recordsOf(record)),
    readOnly: true,
  });

// The first status offered, of a meaning when one is named, as a value in a cell.
export function firstStatus(
  statuses: readonly Choice[],
  meaning?: Meaning,
): string[] {
  const first = statuses.find(
    (status) =>
      offered(status) && (meaning === undefined || status.meaning === meaning),
  );
  return first === undefined ? [] : [first.id];
}
