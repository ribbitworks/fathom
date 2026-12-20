// SPDX-License-Identifier: Apache-2.0

// Reading customers, projects with their milestones, proposals and features as the viewer sees
// them, and the choices they draw on. Part of the data access layer; the caller checks the actor's
// permissions.

import { type Database, featureTeams, people } from "@fathom/db";
import {
  type Activity,
  type Customer,
  type Feature,
  type PlanColumns,
  type ValuedDraft,
  type BuiltInList,
  type RecordTable,
  knownColour,
  unseenMark,
  type List,
  meaningSchema,
  type Milestone,
  type Permission,
  type PlanChoices,
  type RecordRef,
  type Project,
  type ProjectPlan,
  type Proposal,
  projectDates,
  removalReasonsIn,
  removedWhenApplied,
  type RecordType,
  draftSight,
  sameDates,
  seesEmployment,
} from "@fathom/shared";
import { asc } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { listChoices } from "./built-in-lists.ts";
import type { Transaction } from "./changes.ts";
import {
  draftFields,
  eachShown,
  type Recorded,
  shownDrafted,
} from "./draft-records.ts";
import { staffedWork } from "./staffed-work.ts";
import { readTeamDrafts } from "./feature-team-reads.ts";
import {
  type ColumnsState,
  readColumnsOut,
  readColumnsState,
  unseenColumns,
} from "./column-state.ts";
import { liveValuesOf } from "./column-types.ts";
import { readRecordsShown, sightToDecide } from "./linked-people.ts";
import { withOwnersShown } from "./owner-shown.ts";
import { planningColour } from "./planning-colours.ts";
import { readTeamSizeSettings } from "./planning-settings.ts";
import { readListsWithin } from "./list-reads.ts";
import { columnValuesOf, valuesOf } from "./person-fields.ts";
import { readOnce } from "./planning-records.ts";
import { milestoneDays, milestonesOf } from "./project-kinds.ts";
import { text } from "./reporting.ts";
import { fieldOfValue, readerKeyOf } from "./values.ts";
import {
  asPublished,
  type KindState,
  linkedIds,
  type RecordsState,
  shownIds,
  shownVersion,
  stateOf,
  versionOf,
} from "./record-state.ts";
import { readRecordMakers } from "./record-makers.ts";
import {
  type Makers,
  readRecordsState,
  recordKinds,
  type RecordDraftOut,
  recordExtras,
  recordKeyNumber,
} from "./records.ts";
import { hiddenPeople, notStarted } from "./listed-people.ts";
import { readNamedLeavers } from "./named-leavers.ts";
import { readToday } from "./settings.ts";

export type PlanRecords = Omit<
  ProjectPlan,
  "canEdit" | "canEditFeatures" | "canColourFeatures"
>;

// A draft of a record of a table of the plan, naming its added columns as a person's draft does,
// and so the published draft a private one stands over.
function columnDraftOf(draft: RecordDraftOut): ValuedDraft {
  const valuesIn = (fields: RecordDraftOut["live"]) => {
    const inColumns = Object.entries(fields).flatMap(
      ([field, value]): [string, unknown][] => {
        const column = fieldOfValue(field);
        return column === null ? [] : [[column, value]];
      },
    );
    return {
      ...Object.fromEntries(
        Object.entries(fields).filter(
          ([field]) => fieldOfValue(field) === null,
        ),
      ),
      ...liveValuesOf(new Map(inColumns)),
    };
  };
  const editorsIn = (editors: Record<string, string | null>) =>
    Object.fromEntries(
      Object.entries(editors).map(([field, editor]) => [
        readerKeyOf(field),
        editor,
      ]),
    );
  const { shared, ...rest } = draft;
  return {
    ...rest,
    changed: draft.changed.map(readerKeyOf),
    live: valuesIn(draft.live),
    ...(shared === undefined
      ? {}
      : {
          shared: {
            ...shared,
            fields: valuesIn(shared.fields),
            changed: shared.changed.map(readerKeyOf),
            changedBy: editorsIn(shared.changedBy),
          },
        }),
    changedBy: editorsIn(draft.changedBy),
  };
}

// Who drafted a list and its choices is for those who may see Lists, or People, whose
// columns draw on them, as Roles sets out under Columns on Features.
const seesListDrafts = ({ permissions }: Actor) =>
  permissions.includes("configuration:view") ||
  permissions.includes("people:view");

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
      .map((list) => (seesListDrafts(viewer) ? list : withoutDrafts(list))),
  };
}

// The same for each table asked for, the lists read once for all of them, as the columns read them.
// Which columns use a list is for Lists alone, so it isn't read.
export function columnsOutOf(
  transaction: Transaction,
  viewer: Actor,
  state: ColumnsState,
): (table: RecordTable) => Promise<PlanColumns> {
  const readLists = readOnce(() =>
    readListsWithin(transaction, viewer, {
      read: state.lists,
      withUses: false,
    }),
  );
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
  mark: { holdsUnseen?: true },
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
    ...valuedOut(state, makers, "project", id, mark),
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
  mark: { holdsUnseen?: true },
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
    estimateHours:
      typeof proposal.estimateHours === "number"
        ? proposal.estimateHours
        : null,
    removalReasons: reasonsOf(proposal),
    ...valuedOut(state, makers, "proposal", id, mark),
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

// The marks of the allocations' drafts that staff the work or stop it, where they change it.
const staffedMarks = (staffed: ReturnType<typeof staffedWork>, id: string) => {
  const marks = staffed.drafts.get(id);
  return marks === undefined ? {} : { staffedDrafts: marks };
};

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
    colour: planningColour(state, type, id),
    description: text(record.description),
    note: text(record.note),
    staffed: staffed.drafted.has(id),
    staffedLive: staffed.live.has(id),
    ...staffedMarks(staffed, id),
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
    startStreamId: text(feature.startStreamId),
    startCycle: text(feature.startCycle),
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
    startMonth: text(activity.startMonth),
    releaseId: text(activity.releaseId),
    projectId: text(activity.projectId),
  };
}

export const noColumns: PlanColumns = { fields: [], order: [], lists: [] };

// The plan's kinds a role sees every live record of by its permissions alone: features and
// activities with features, and the rest with the plan.
const permissionOfKind = {
  customer: "plan:view",
  project: "plan:view",
  proposal: "plan:view",
  feature: "features:view",
  activity: "features:view",
} as const satisfies Record<string, Permission>;

export type ListedPlanKind = keyof typeof permissionOfKind;

export const listedPlanKinds = Object.keys(
  permissionOfKind,
) as ListedPlanKind[];

export const seesPlanKind = (reader: Actor, kind: ListedPlanKind): boolean =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  reader.permissions.includes(permissionOfKind[kind]);

// The plan's records a reader may see, each kind with its columns, and milestones' columns with
// projects. Every read and every change's answer goes through it.
export function seenRecords(reader: Actor, records: PlanRecords): PlanRecords {
  const sees = (kind: ListedPlanKind) => seesPlanKind(reader, kind);
  return {
    customers: sees("customer") ? records.customers : [],
    customerColumns: sees("customer") ? records.customerColumns : noColumns,
    projects: sees("project") ? records.projects : [],
    projectColumns: sees("project") ? records.projectColumns : noColumns,
    milestoneColumns: sees("project") ? records.milestoneColumns : noColumns,
    proposals: sees("proposal") ? records.proposals : [],
    proposalColumns: sees("proposal") ? records.proposalColumns : noColumns,
    features: sees("feature") ? records.features : [],
    featureColumns: sees("feature") ? records.featureColumns : noColumns,
    activities: sees("activity") ? records.activities : [],
    activityColumns: sees("activity") ? records.activityColumns : noColumns,
  };
}

// Whether a field is a record's own, or a value in a column not among those hidden.
export const seenField = (hidden: ReadonlySet<string>, field: string) => {
  const column = fieldOfValue(field);
  return column === null || !hidden.has(column);
};

// The plan's records as a reader sees them, live and in drafts, without the people or the columns'
// values hidden from them. A draft changing only those is no draft to them, as the shared rule for
// drafts seen in part sets out. One changing more is kept, named among those seen in part, without
// its rejection's reason, which may name what they can't see.
async function seenState(
  transaction: Transaction,
  viewer: Actor,
  state: RecordsState,
  hidden: ReadonlySet<string>,
  today: string,
): Promise<{ state: RecordsState; partlySeen: ReadonlySet<string> }> {
  const partlySeen = new Set<string>();
  const seen = (field: string) => seenField(hidden, field);
  const kept = (record: Recorded): Recorded =>
    Object.fromEntries(Object.entries(record).filter(([field]) => seen(field)));
  const seenOf = async (type: "feature" | "activity"): Promise<KindState> => {
    const kind = stateOf(state, type);
    const shown = await readRecordsShown(
      transaction,
      viewer,
      kind,
      type === "feature" ? "features" : "activities",
      today,
    );
    const { live, drafts } = shown;
    if (
      hidden.size === 0 &&
      shown.partlySeen.size === 0 &&
      shown.sharedPartlySeen.size === 0
    ) {
      return { ...kind, live, drafts };
    }
    for (const id of drafts.keys()) {
      if (sightToDecide(shown, id, seen) === "part") partlySeen.add(id);
    }
    return {
      ...kind,
      live: new Map([...live].map(([id, record]) => [id, kept(record)])),
      drafts: eachShown(drafts, (id, draft) => {
        const sight = draftSight(draftFields(live.get(id), draft), seen);
        if (sight === "none") return undefined;
        if (sight === "all") return draft;
        return { ...draft, fields: kept(draft.fields), reason: null };
      }),
    };
  };
  return {
    state: {
      ...state,
      feature: await seenOf("feature"),
      activity: await seenOf("activity"),
    },
    partlySeen,
  };
}

// The owners of the projects and proposals, live, as their drafts make them, and as the published
// drafts alone do, by record.
const ownersOf = (state: RecordsState) =>
  (["project", "proposal"] as const).flatMap((type) =>
    shownIds(state, type).map((id) => {
      const live = stateOf(state, type).live.get(id);
      const draft = stateOf(state, type).drafts.get(id);
      const published = draft?.unpublished === true ? draft.shared : draft;
      return {
        type,
        id,
        live: text(live?.ownerId),
        shown: text(shownVersion(state, type, id)?.ownerId),
        published: text(shownDrafted(live, published)?.ownerId),
      };
    }),
  );

// The people a decision on the records given makes or stops being an owner, as drafted against
// live. A role that doesn't see one can't tell what the decision does, so may not make it.
export const ownersDecided = (
  state: RecordsState,
  records: readonly RecordRef[],
): string[] =>
  records.flatMap(({ type, id }) => {
    if (type !== "project" && type !== "proposal") return [];
    const live = text(stateOf(state, type).live.get(id)?.ownerId);
    const drafted = text(versionOf(state, type, id)?.ownerId);
    return live === drafted
      ? []
      : [live, drafted].filter((owner) => owner !== null);
  });

export async function planOut(
  transaction: Transaction,
  viewer: Actor,
  read: RecordsState,
  today: string,
): Promise<PlanRecords> {
  const columns = await readColumnsState(transaction, viewer.user.id);
  const unseen = unseenColumns(columns, viewer);
  const { state, partlySeen } = await seenState(
    transaction,
    viewer,
    read,
    unseen,
    today,
  );
  const approvesWork = viewer.permissions.includes("features:approve");
  const markOf = (id: string) =>
    unseenMark(partlySeen.has(id) ? "part" : "all", approvesWork);
  const owners = ownersOf(state);
  const approvesPlan = viewer.permissions.includes("plan:approve");
  const decided = approvesPlan ? asPublished(read) : read;
  // Each judged by its own owners, as rejecting it alone is; one taken along by approving another
  // carries its own mark, which marks the other on the Drafts page.
  const decidedOwners = new Map(
    approvesPlan
      ? owners.map(({ type, id }) => [
          id,
          ownersDecided(decided, [{ type, id }]),
        ])
      : [],
  );
  const hidden = await hiddenPeople(
    transaction,
    viewer,
    owners.flatMap(({ id, live, shown, published }) => [
      ...[live, shown, published].filter((owner) => owner !== null),
      ...(decidedOwners.get(id) ?? []),
    ]),
    "projects",
    today,
  );
  const seenOwner = (id: string | null) =>
    id === null || hidden.has(id) ? null : id;
  // Someone hidden may have been the owner between the two, so a role that hides anyone isn't told who
  // else changed an owner that reads the same to it once their changes are published.
  const ownerUnchanged = new Set(
    owners
      .filter(
        ({ live, published }) =>
          !seesEmployment(viewer) && seenOwner(live) === seenOwner(published),
      )
      .map(({ id }) => id),
  );
  const shown = {
    ...state,
    project: withOwnersShown(state.project, hidden),
    proposal: withOwnersShown(state.proposal, hidden),
  };
  const makers = await readRecordMakers(
    transaction,
    shown,
    viewer,
    (field, id, byViewer) =>
      seenField(unseen, field) &&
      (byViewer || field !== "ownerId" || !ownerUnchanged.has(id)),
  );
  const ownedMarkOf = (id: string) =>
    unseenMark(
      (decidedOwners.get(id) ?? []).some((owner) => hidden.has(owner))
        ? "part"
        : "all",
      approvesPlan,
    );
  const staffed = staffedWork(shown);
  const projects = inOrder(shown, "project").map((id) =>
    projectOut(shown, makers, id, today, ownedMarkOf(id)),
  );
  const proposals = inOrder(shown, "proposal").map((id) =>
    proposalOut(shown, makers, id, ownedMarkOf(id)),
  );
  const columnsOf = columnsOutOf(transaction, viewer, columns);
  return seenRecords(viewer, {
    customers: inOrder(shown, "customer").map((id) =>
      customerOut(shown, makers, id),
    ),
    projects,
    proposals,
    features: inOrder(shown, "feature").map((id) =>
      featureOut(shown, makers, staffed, id, markOf),
    ),
    activities: inOrder(shown, "activity").map((id) =>
      activityOut(shown, makers, staffed, id, markOf),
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
      const state = await readRecordsState(
        transaction,
        viewer.user.id,
        recordKinds,
        { shown: true },
      );
      return planOut(transaction, viewer, state, today);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// What the plan's records draw on. A reader who doesn't see start and end dates is sent nobody not yet
// started, and only those who have left whom their own plan names, since its cells need the names.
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
  const named = seesAll
    ? new Set<string>()
    : await readNamedLeavers(database, reader, today);
  const hasLeft = ({ endDate }: { endDate: string | null }) =>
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
          named.has(person.id) ||
          (!notStarted(person, today) && !hasLeft(person)),
      )
      .map((person) => ({
        id: person.id,
        name: person.name,
        retired: hasLeft(person),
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
    ...(reader.permissions.includes("configuration:view")
      ? { teamSize: await readTeamSizeSettings(database) }
      : {}),
  };
}
