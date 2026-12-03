// SPDX-License-Identifier: Apache-2.0

// Reading customers, projects with their milestones, proposals and features as the viewer sees
// them, and the choices they draw on. Part of the data access layer; the caller checks the actor's
// permissions.

import {
  type Database,
  drafts,
  featureTeams,
  people,
  privateChanges,
  projects as projectRows,
  proposals as proposalRows,
} from "@fathom/db";
import {
  type Activity,
  type Customer,
  type Feature,
  type PlanColumns,
  type ValuedDraft,
  type BuiltInList,
  type RecordTable,
  draftSight,
  knownColour,
  unseenMark,
  type List,
  meaningSchema,
  type Milestone,
  type PlanChoices,
  type Project,
  type ProjectPlan,
  type Proposal,
  projectDates,
  removalReasonsIn,
  removedWhenApplied,
  type RecordType,
  sameDates,
  seesEmployment,
} from "@fathom/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { listChoices } from "./built-in-lists.ts";
import type { Transaction } from "./changes.ts";
import { type Draft, draftFields, type Recorded } from "./draft-records.ts";
import { staffedWork } from "./allocations.ts";
import { readTeamDrafts } from "./feature-team-reads.ts";
import {
  type ColumnsState,
  readColumnsOut,
  readColumnsState,
  unseenColumns,
} from "./column-state.ts";
import { liveValuesOf } from "./column-types.ts";
import { readListsWithin } from "./list-reads.ts";
import { columnValuesOf, valuesOf } from "./person-fields.ts";
import { readOnce } from "./planning-records.ts";
import { milestoneDays, milestonesOf } from "./project-kinds.ts";
import { text } from "./reporting.ts";
import { fieldOfValue } from "./values.ts";
import {
  type KindState,
  linkedIds,
  type RecordsState,
  shownIds,
  shownVersion,
  stateOf,
} from "./record-state.ts";
import { readRecordMakers } from "./record-makers.ts";
import {
  type Makers,
  readRecordsState,
  type RecordDraftOut,
  recordExtras,
  recordKeyNumber,
} from "./records.ts";
import { hiddenPeople, notStarted } from "./people-reads.ts";
import { readToday } from "./settings.ts";

export type PlanRecords = Omit<ProjectPlan, "canEdit" | "canEditFeatures">;

// A draft of a record of a table of the plan, naming its added columns as a person's draft does.
function columnDraftOf(draft: RecordDraftOut): ValuedDraft {
  const columnOf = (field: string) => fieldOfValue(field) ?? field;
  const inColumns = Object.entries(draft.live).flatMap(
    ([field, value]): [string, unknown][] => {
      const column = fieldOfValue(field);
      return column === null ? [] : [[column, value]];
    },
  );
  return {
    ...draft,
    changed: draft.changed.map(columnOf),
    live: {
      ...Object.fromEntries(
        Object.entries(draft.live).filter(
          ([field]) => fieldOfValue(field) === null,
        ),
      ),
      ...liveValuesOf(new Map(inColumns)),
    },
    changedBy: Object.fromEntries(
      Object.entries(draft.changedBy).map(([field, editor]) => [
        columnOf(field),
        editor,
      ]),
    ),
  };
}

// Who drafted a list and its choices is for those who may see Lists, or People, whose
// columns draw on them, as Roles sets out under Columns on Features.
const seesListDrafts = ({ permissions }: Actor) =>
  permissions.includes("configuration:view") ||
  permissions.includes("people:view");

// Which columns use a list is for Lists alone.
function withoutUses(list: List): List {
  const plain = { ...list };
  delete plain.usedBy;
  return plain;
}

function withoutDrafts(list: List): List {
  const plain: List = {
    ...list,
    choices: list.choices.map((listed) => {
      const choice = { ...listed };
      delete choice.draft;
      return choice;
    }),
  };
  delete plain.draft;
  delete plain.orderDraft;
  return plain;
}

// The columns added to a table of the plan as the viewer sees them, and the lists they draw on.
// Those lists' choices go to everyone who sees the table, so only General ones are sent, as a column
// there may draw only on those.
async function planColumnsOut(
  transaction: Transaction,
  viewer: Actor,
  table: RecordTable,
  state: ColumnsState,
  readLists: () => Promise<readonly List[]>,
): Promise<PlanColumns> {
  const { fields, order } = await readColumnsOut(
    transaction,
    viewer,
    table,
    state,
  );
  const drawnOn = new Set(
    fields.flatMap((field) =>
      [field.listId, field.draft?.live.listId].filter(
        (id) => typeof id === "string",
      ),
    ),
  );
  const lists = drawnOn.size === 0 ? [] : await readLists();
  return {
    fields,
    order,
    lists: lists
      .filter((list) => drawnOn.has(list.id) && list.visibility === "general")
      .map((list) =>
        withoutUses(seesListDrafts(viewer) ? list : withoutDrafts(list)),
      ),
  };
}

// The same for each table asked for, the lists read once for all of them.
export function columnsOutOf(
  transaction: Transaction,
  viewer: Actor,
  state: ColumnsState,
): (table: RecordTable) => Promise<PlanColumns> {
  const readLists = readOnce(() => readListsWithin(transaction, viewer));
  return (table) =>
    planColumnsOut(transaction, viewer, table, state, readLists);
}

// The records of a kind shown: the live ones by name, then those drafted to be added, in the order
// drafted.
export function inOrder(state: RecordsState, type: RecordType): string[] {
  const { live } = stateOf(state, type);
  const name = (id: string) => String(shownVersion(state, type, id)?.name);
  return [
    ...[...live.keys()].sort((a, b) => name(a).localeCompare(name(b))),
    ...shownIds(state, type).filter((id) => !live.has(id)),
  ];
}

function milestoneOut(
  state: RecordsState,
  makers: Makers,
  id: string,
): Milestone {
  const milestone = shownVersion(state, "milestone", id) as Recorded;
  return {
    id,
    keyNumber: recordKeyNumber(state, "milestone", id),
    projectId: String(milestone.projectId),
    name: String(milestone.name),
    date: String(milestone.date),
    customerDelivery: milestone.customerDelivery === true,
    ...valuedOut(state, makers, "milestone", id),
  };
}

// A project's milestones by day, its dates as their drafts make them, those drafted to be removed
// left out, and, where that differs, its dates from the live milestones.
function projectOut(
  state: RecordsState,
  makers: Makers,
  id: string,
  today: string,
): Project {
  const project = shownVersion(state, "project", id) as Recorded;
  const found = milestonesOf(state, id);
  const { live, drafted } = milestoneDays(state, id);
  const dates = projectDates(drafted, today);
  const liveDates = projectDates(live, today);
  return {
    id,
    keyNumber: recordKeyNumber(state, "project", id),
    name: String(project.name),
    externalId: text(project.externalId),
    ownerId: text(project.ownerId),
    customerIds: linkedIds(project, "customerIds"),
    proposalIds: linkedIds(project, "proposalIds"),
    featureIds: linkedIds(project, "featureIds"),
    milestones: found
      .map((milestone) => milestoneOut(state, makers, milestone))
      .sort(
        (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
      ),
    dates,
    ...(sameDates(dates, liveDates) ? {} : { liveDates }),
    ...valuedOut(state, makers, "project", id),
  };
}

// A record's values in its table's added columns, and its draft naming them by column, as the
// viewer sees them, with the mark its draft carries if the viewer sees only part of it, which they
// may only where the table's columns link to others.
export function valuedOut(
  state: RecordsState,
  makers: Makers,
  type: RecordType,
  id: string,
  mark: { holdsUnseen?: true } = {},
) {
  const record = shownVersion(state, type, id) as Recorded;
  const { draft } = recordExtras(state, makers, type, id);
  return {
    values: Object.fromEntries(valuesOf(record)),
    ...columnValuesOf(record),
    ...(draft === undefined
      ? {}
      : { draft: { ...columnDraftOf(draft), ...mark } }),
  };
}

// The reasons a proposal keeps for the features removed from it, by feature.
export const reasonsOf = (
  proposal: Recorded | undefined,
): Record<string, string> => removalReasonsIn(proposal?.removalReasons);

function proposalOut(
  state: RecordsState,
  makers: Makers,
  id: string,
): Proposal {
  const proposal = shownVersion(state, "proposal", id) as Recorded;
  return {
    id,
    keyNumber: recordKeyNumber(state, "proposal", id),
    name: String(proposal.name),
    externalId: text(proposal.externalId),
    link: text(proposal.link),
    ownerId: text(proposal.ownerId),
    customerIds: linkedIds(proposal, "customerIds"),
    statusId: String(proposal.statusId),
    featureIds: linkedIds(proposal, "featureIds"),
    removalReasons: reasonsOf(proposal),
    ...valuedOut(state, makers, "proposal", id),
  };
}

function customerOut(
  state: RecordsState,
  makers: Makers,
  id: string,
): Customer {
  const customer = shownVersion(state, "customer", id) as Recorded;
  return {
    id,
    keyNumber: recordKeyNumber(state, "customer", id),
    name: String(customer.name),
    description: text(customer.description),
    note: text(customer.note),
    ...valuedOut(state, makers, "customer", id),
  };
}

// The planning fields a feature and an activity share, as the viewer sees them.
export function planningOut(
  state: RecordsState,
  makers: Makers,
  staffed: ReturnType<typeof staffedWork>,
  type: "feature" | "activity",
  id: string,
  markOf: (id: string) => { holdsUnseen?: true },
) {
  const record = shownVersion(state, type, id) as Recorded;
  return {
    id,
    keyNumber: recordKeyNumber(state, type, id),
    name: String(record.name),
    statusId: String(record.statusId),
    priorityId: text(record.priorityId),
    sizeId: text(record.sizeId),
    riskId: text(record.riskId),
    neededBy: text(record.neededBy),
    estimateHours:
      typeof record.estimateHours === "number" ? record.estimateHours : null,
    featureTeamId: text(record.featureTeamId),
    description: text(record.description),
    note: text(record.note),
    staffed: staffed.drafted.has(id),
    staffedLive: staffed.live.has(id),
    ...valuedOut(state, makers, type, id, markOf(id)),
  };
}

function featureOut(
  state: RecordsState,
  makers: Makers,
  staffed: ReturnType<typeof staffedWork>,
  id: string,
  markOf: (id: string) => { holdsUnseen?: true },
): Feature {
  const feature = shownVersion(state, "feature", id) as Recorded;
  return {
    ...planningOut(state, makers, staffed, "feature", id, markOf),
    customerIds: linkedIds(feature, "customerIds"),
    targetStreamId: text(feature.targetStreamId),
    targetCycle: text(feature.targetCycle),
  };
}

function activityOut(
  state: RecordsState,
  makers: Makers,
  staffed: ReturnType<typeof staffedWork>,
  id: string,
  markOf: (id: string) => { holdsUnseen?: true },
): Activity {
  const activity = shownVersion(state, "activity", id) as Recorded;
  return {
    ...planningOut(state, makers, staffed, "activity", id, markOf),
    releaseId: text(activity.releaseId),
    projectId: text(activity.projectId),
  };
}

export const noColumns: PlanColumns = { fields: [], order: [], lists: [] };

// The plan's records a reader may see: features, activities and their columns with features, and
// the rest, with their columns, with the plan. Every read and every change's answer goes
// through it.
export function seenRecords(reader: Actor, records: PlanRecords): PlanRecords {
  const seesPlan = reader.permissions.includes("plan:view");
  const seesFeatures = reader.permissions.includes("features:view");
  return {
    customers: seesPlan ? records.customers : [],
    customerColumns: seesPlan ? records.customerColumns : noColumns,
    projects: seesPlan ? records.projects : [],
    projectColumns: seesPlan ? records.projectColumns : noColumns,
    milestoneColumns: seesPlan ? records.milestoneColumns : noColumns,
    proposals: seesPlan ? records.proposals : [],
    proposalColumns: seesPlan ? records.proposalColumns : noColumns,
    features: seesFeatures ? records.features : [],
    featureColumns: seesFeatures ? records.featureColumns : noColumns,
    activities: seesFeatures ? records.activities : [],
    activityColumns: seesFeatures ? records.activityColumns : noColumns,
  };
}

// A project or proposal with an owner the reader doesn't see named by none, live and drafted, as a
// feature team's lead is. A draft whose owner then reads the same before and after, such as one
// adding a record with such an owner, changes no owner to the reader, and a changed record's draft
// changing nothing else is no draft. A rejection's reason may name them too, so it is left out.
export function ownerShown<Rec extends Project | Proposal>(
  record: Rec,
  hidden: ReadonlySet<string>,
): Rec {
  const shown = (owner: unknown) =>
    typeof owner === "string" && !hidden.has(owner) ? owner : null;
  const ownerId = shown(record.ownerId);
  if (record.draft?.changed.includes("ownerId") !== true) {
    return { ...record, ownerId };
  }
  const { reason, ...unexplained } = record.draft;
  const namesHidden = [record.ownerId, record.draft.live.ownerId].some(
    (owner) => typeof owner === "string" && hidden.has(owner),
  );
  const draft = {
    ...unexplained,
    ...(reason === undefined || namesHidden ? {} : { reason }),
  };
  const before = shown(draft.live.ownerId);
  if (before !== ownerId) {
    const live =
      "ownerId" in draft.live ? { ...draft.live, ownerId: before } : draft.live;
    return { ...record, ownerId, draft: { ...draft, live } };
  }
  const changed = draft.changed.filter((field) => field !== "ownerId");
  return {
    ...record,
    ownerId,
    draft:
      changed.length === 0 && draft.action === "changed"
        ? undefined
        : {
            ...draft,
            changed,
            live: without(draft.live, "ownerId"),
            changedBy: without(draft.changedBy ?? {}, "ownerId"),
          },
  };
}

// An object with one key left out.
const without = <Value>(
  object: Readonly<Record<string, Value>>,
  key: string,
): Record<string, Value> =>
  Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));

// Whether a field is a record's own, or a value in a column not among those hidden.
export const seenField = (hidden: ReadonlySet<string>, field: string) => {
  const column = fieldOfValue(field);
  return column === null || !hidden.has(column);
};

// The plan's records as a reader sees them, without the values of the columns hidden from them,
// live and in drafts. A draft holding only hidden fields is no draft to them,
// as the shared rule for drafts seen in part sets out. One holding some is kept, named among
// those seen in part, without its rejection's reason, which may name what they can't see.
function withoutColumns(
  state: RecordsState,
  hidden: ReadonlySet<string>,
): { state: RecordsState; partlySeen: ReadonlySet<string> } {
  const partlySeen = new Set<string>();
  if (hidden.size === 0) return { state, partlySeen };
  const seen = (field: string) => seenField(hidden, field);
  const kept = (record: Recorded): Recorded =>
    Object.fromEntries(Object.entries(record).filter(([field]) => seen(field)));
  const seenOf = (type: "feature" | "activity"): KindState => {
    const { live, drafts, ...rest } = stateOf(state, type);
    const sightOf = (id: string, draft: Draft) =>
      draftSight(draftFields(live.get(id), draft), seen);
    return {
      ...rest,
      live: new Map([...live].map(([id, record]) => [id, kept(record)])),
      drafts: new Map(
        [...drafts].flatMap(([id, draft]): [string, Draft][] => {
          const sight = sightOf(id, draft);
          if (sight === "none") return [];
          if (sight === "all") return [[id, draft]];
          partlySeen.add(id);
          return [[id, { ...draft, fields: kept(draft.fields), reason: null }]];
        }),
      ),
    };
  };
  return {
    state: {
      ...state,
      feature: seenOf("feature"),
      activity: seenOf("activity"),
    },
    partlySeen,
  };
}

// The owners of the projects and proposals, live and as their drafts make them, by record.
const ownersOf = (state: RecordsState) =>
  (["project", "proposal"] as const).flatMap((type) =>
    shownIds(state, type).map((id) => ({
      id,
      live: text(stateOf(state, type).live.get(id)?.ownerId),
      shown: text(shownVersion(state, type, id)?.ownerId),
    })),
  );

export async function planOut(
  transaction: Transaction,
  viewer: Actor,
  read: RecordsState,
  today: string,
): Promise<PlanRecords> {
  const columns = await readColumnsState(transaction, viewer.user.id);
  const unseen = unseenColumns(columns, viewer);
  const { state, partlySeen } = withoutColumns(read, unseen);
  const approvesWork = viewer.permissions.includes("features:approve");
  const markOf = (id: string) =>
    unseenMark(partlySeen.has(id) ? "part" : "all", approvesWork);
  const owners = ownersOf(state);
  const hidden = await hiddenPeople(
    transaction,
    viewer,
    owners.flatMap(({ live, shown }) =>
      [live, shown].filter((id) => id !== null),
    ),
    today,
  );
  const seenOwner = (id: string | null) =>
    id === null || hidden.has(id) ? null : id;
  // Someone hidden may have been the owner between the two, so a role that hides anyone isn't told who
  // changed an owner that reads the same to it.
  const ownerUnchanged = new Set(
    owners
      .filter(
        ({ live, shown }) =>
          !seesEmployment(viewer) && seenOwner(live) === seenOwner(shown),
      )
      .map(({ id }) => id),
  );
  const makers = await readRecordMakers(
    transaction,
    state,
    viewer,
    (field, id) =>
      seenField(unseen, field) &&
      !(field === "ownerId" && ownerUnchanged.has(id)),
  );
  const staffed = staffedWork(state);
  const projects = inOrder(state, "project").map((id) =>
    projectOut(state, makers, id, today),
  );
  const proposals = inOrder(state, "proposal").map((id) =>
    proposalOut(state, makers, id),
  );
  const columnsOf = columnsOutOf(transaction, viewer, columns);
  return seenRecords(viewer, {
    customers: inOrder(state, "customer").map((id) =>
      customerOut(state, makers, id),
    ),
    projects: projects.map((project) => ownerShown(project, hidden)),
    proposals: proposals.map((proposal) => ownerShown(proposal, hidden)),
    features: inOrder(state, "feature").map((id) =>
      featureOut(state, makers, staffed, id, markOf),
    ),
    activities: inOrder(state, "activity").map((id) =>
      activityOut(state, makers, staffed, id, markOf),
    ),
    customerColumns: await columnsOf("customers"),
    projectColumns: await columnsOf("projects"),
    milestoneColumns: await columnsOf("milestones"),
    proposalColumns: await columnsOf("proposals"),
    activityColumns: await columnsOf("activities"),
    featureColumns: await columnsOf("features"),
  });
}

// Every customer, project, proposal, and feature as the viewer sees them.
export async function readPlanRecords(
  database: Database,
  viewer: Actor,
  asOf?: string,
): Promise<PlanRecords> {
  const today = asOf ?? (await readToday(database));
  // Read as of one moment, so an approval saved meanwhile is seen whole or not at all.
  return database.transaction(
    async (transaction) => {
      const state = await readRecordsState(transaction, viewer.user.id);
      return planOut(transaction, viewer, state, today);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// The people owning a project or proposal, live or in a draft the reader sees.
async function readOwnerIds(
  database: Database,
  reader: Actor,
): Promise<Set<string | null>> {
  const owned = ["project", "proposal"];
  const ownerId = (table: typeof drafts | typeof privateChanges) =>
    sql<string | null>`${table.fields}->>'ownerId'`;
  const rows = await database
    .select({ ownerId: sql<string | null>`${projectRows.ownerId}::text` })
    .from(projectRows)
    .unionAll(
      database
        .select({ ownerId: sql<string | null>`${proposalRows.ownerId}::text` })
        .from(proposalRows),
    )
    .unionAll(
      database
        .select({ ownerId: ownerId(drafts) })
        .from(drafts)
        .where(inArray(drafts.recordType, owned)),
    )
    .unionAll(
      database
        .select({ ownerId: ownerId(privateChanges) })
        .from(privateChanges)
        .where(
          and(
            inArray(privateChanges.recordType, owned),
            eq(privateChanges.userId, reader.user.id),
          ),
        ),
    );
  return new Set(rows.map((row) => row.ownerId));
}

// People as owners, by name alone, those whose end date has passed retired. A reader who doesn't see
// start and end dates is sent neither those not yet started nor those who have left, as People
// lists them, but for those the plan still names as an owner; the proposal and
// feature statuses and features' priorities, sizes, with their weights, and risks, in their lists'
// order, and the live feature teams by name, with their colours, those drafted to be removed
// retired.
export async function readPlanChoices(
  database: Database,
  reader: Actor,
): Promise<PlanChoices> {
  const today = await readToday(database);
  const owners = await database
    .select({
      id: people.id,
      name: people.preferredName,
      startDate: people.startDate,
      endDate: people.endDate,
    })
    .from(people)
    .orderBy(asc(people.preferredName), asc(people.id));
  const seesAll = seesEmployment(reader);
  const ownerIds = seesAll
    ? new Set<string | null>()
    : await readOwnerIds(database, reader);
  const left = ({ endDate }: { endDate: string | null }) =>
    endDate !== null && endDate < today;
  const featureStatuses = await listChoices(database, "feature-statuses");
  const offered = async (key: BuiltInList) =>
    (await listChoices(database, key)).map(({ id, name, retired }) => ({
      id,
      name,
      retired,
    }));
  const teams = await database
    .select({
      id: featureTeams.id,
      name: featureTeams.name,
      colour: featureTeams.colour,
    })
    .from(featureTeams)
    .orderBy(asc(featureTeams.name), asc(featureTeams.id));
  const teamDrafts = await readTeamDrafts(database);
  return {
    owners: owners
      .filter(
        (person) =>
          seesAll ||
          (!notStarted(person, today) &&
            (!left(person) || ownerIds.has(person.id))),
      )
      .map((person) => ({
        id: person.id,
        name: person.name,
        retired: left(person),
      })),
    statuses: await offered("proposal-statuses"),
    featureStatuses: featureStatuses.map((status) => ({
      ...status,
      meaning: meaningSchema.parse(status.meaning),
    })),
    priorities: await offered("feature-priorities"),
    sizes: (await listChoices(database, "feature-sizes")).map(
      ({ id, name, retired, weight }) => ({ id, name, retired, weight }),
    ),
    risks: await offered("feature-risks"),
    featureTeams: teams.map((team) => ({
      ...team,
      colour: knownColour(team.colour),
      retired: removedWhenApplied({ draft: teamDrafts.get(team.id) }),
    })),
  };
}
