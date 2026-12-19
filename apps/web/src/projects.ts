// SPDX-License-Identifier: Apache-2.0

// The plan's records through the server's API: reading them, with what they pick from, changes to
// features' projects and proposals, and each project's and proposal's scope history.

import {
  type Show,
  type AddedPlan,
  type PaletteColour,
  addedPlanSchema,
  withSchedule,
  type Choice,
  type Activity,
  activityOwnerSubject,
  type ActivityRequest,
  type Customer,
  type CustomerRequest,
  type EffortConversions,
  type Feature,
  type PlanColumns,
  featureNamerKeys,
  type FeatureProjectsRequest,
  featureProjectsRequestSchema,
  type FeatureRequest,
  type Milestone,
  type MilestoneRequest,
  type PlanAddingRequests,
  type PlanChoice,
  type PlanChoices,
  planChoicesSchema,
  type PlanColumnsHeld,
  planColumnsIn,
  planTables,
  type Project,
  type ProjectPlan,
  projectPlanSchema,
  type ProjectRequest,
  projectSubjects,
  type Proposal,
  type ProposalRequest,
  type ReleaseStream,
  type RemovalReasonRequest,
  type PlanAnswer,
  planAnswerSchema,
  type SavedPlan,
  savedPlanSchema,
  type TeamSizeSettings,
  scopeHistorySchema,
  unseenRelease,
} from "@fathom/shared";
import { queryOptions } from "@tanstack/react-query";
import { getJson, sendDeleteFor, sendJson, sendJsonFor } from "./api.ts";
import type { CellChange } from "./cell-kinds.tsx";
import type { LinkableRecords } from "./added-columns.ts";
import type { LookupTexts } from "./lookup-cells.ts";
import { choice } from "./lists.ts";
import { type RecordNode, recordNode } from "./record-drafts.ts";
import {
  includesCycle,
  keptReleases,
  releaseDate,
  shownColour,
  streamsShown,
} from "./releases.ts";
import { formatDay, wholeDay } from "./day-formats.ts";
import { recordNamedIn } from "./identified.ts";
import type { Renaming } from "./grid-drafts.ts";

export const projectPlanQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: async () => getJson("/api/projects", projectPlanSchema),
});

export const planChoicesQuery = queryOptions({
  queryKey: ["plan-choices"],
  queryFn: async () => getJson("/api/projects/choices", planChoicesSchema),
});

// A plan's choice, as a table's columns offer it.
export const asChoices = (choices: readonly PlanChoice[]): Choice[] =>
  choices.map(({ id, name, retired }) => choice(id, name, retired));

export type PlanKind =
  "customer" | "project" | "proposal" | "feature" | "activity";

export type PlanRequest =
  | { type: "customer"; request: CustomerRequest }
  | { type: "project"; request: ProjectRequest }
  | { type: "proposal"; request: ProposalRequest }
  | { type: "feature"; request: FeatureRequest }
  | { type: "activity"; request: ActivityRequest };

const paths: Readonly<Record<PlanKind, string>> = {
  customer: "/api/customers",
  project: "/api/projects",
  proposal: "/api/proposals",
  feature: "/api/features",
  activity: "/api/activities",
};

const recordPath = (type: PlanKind, id: string) =>
  // The kind is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  `${paths[type]}/${encodeURIComponent(id)}`;

// Where each kind is added: a milestone with its project named, so those of several projects are
// added at once.
const addingPaths: Readonly<Record<PlanRecordKind, string>> = {
  ...paths,
  milestone: "/api/milestones",
};

// Records of one kind, as adding them asks.
export type PlanAdding = {
  [Kind in PlanRecordKind]: [
    kind: Kind,
    records: readonly PlanAddingRequests[Kind][],
  ];
}[PlanRecordKind];

// Adds records of one kind, all saved together or none, and gives their identifiers in the order
// given and the change set they were saved in.
export const addRecords = (
  ...[kind, records]: PlanAdding
): Promise<AddedPlan> =>
  // The kind is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  sendJsonFor("POST", addingPaths[kind], { records }, addedPlanSchema);

export const changeRecord = (
  id: string,
  { type, request }: PlanRequest,
): Promise<SavedPlan> =>
  sendJsonFor("PUT", recordPath(type, id), request, savedPlanSchema);

// A colour is no draft, so it is saved at once.
export const setPlanningColour = (
  type: "feature" | "activity",
  id: string,
  colour: PaletteColour | null,
): Promise<void> =>
  sendJson("PUT", `${recordPath(type, id)}/colour`, { colour });

export const removeRecord = (type: PlanKind, id: string): Promise<PlanAnswer> =>
  sendDeleteFor(recordPath(type, id), planAnswerSchema);

// The kinds of record that name features: the field a feature's row shows them in, and where the
// plan holds them.
export const featureNamers = {
  project: { key: featureNamerKeys.project, records: "projects" },
  proposal: { key: featureNamerKeys.proposal, records: "proposals" },
} as const satisfies Record<
  keyof typeof featureNamerKeys,
  {
    key: keyof FeatureProjectsRequest;
    records: keyof Pick<ProjectPlan, "projects" | "proposals">;
  }
>;

const namerKinds = Object.values(featureNamers);
const namerKeys: readonly string[] = Object.values(featureNamerKeys);

// A project or proposal, as one that names features.
export interface FeatureNamer {
  type: keyof typeof featureNamers;
  id: string;
}

// A change to a feature split into the projects and proposals that name it, and its own fields.
export function namersIn(change: CellChange & Record<string, unknown>): {
  namers: Partial<FeatureProjectsRequest>;
  own: CellChange & Record<string, unknown>;
} {
  const entries = Object.entries(change);
  return {
    namers: featureProjectsRequestSchema.parse(
      Object.fromEntries(entries.filter(([key]) => namerKeys.includes(key))),
    ),
    own: Object.fromEntries(
      entries.filter(([key]) => !namerKeys.includes(key)),
    ),
  };
}

// The plan with a feature named by the projects and proposals a change gives, and by no others of
// those kinds.
export function withNamers(
  plan: ProjectPlan,
  featureId: string,
  namers: Partial<FeatureProjectsRequest>,
): ProjectPlan {
  return namerKinds.reduce((next, { key, records }) => {
    // The key is always one of the fixed keys above.
    // eslint-disable-next-line security/detect-object-injection
    const named = namers[key];
    if (named === undefined) return next;
    return {
      ...next,
      // eslint-disable-next-line security/detect-object-injection
      [records]: next[records].map((record) => {
        const others = record.featureIds.filter((id) => id !== featureId);
        return {
          ...record,
          featureIds: named.includes(record.id)
            ? [...others, featureId].sort()
            : others,
        };
      }),
    };
  }, plan);
}

export const changeFeatureProjects = (
  featureId: string,
  request: Partial<FeatureProjectsRequest>,
): Promise<SavedPlan> =>
  sendJsonFor(
    "PUT",
    `${recordPath("feature", featureId)}/projects-and-proposals`,
    request,
    savedPlanSchema,
  );

// The features a project or proposal was given and had removed, read again with the plan.
export const scopeHistoryQuery = (type: "project" | "proposal", id: string) =>
  queryOptions({
    queryKey: [...projectPlanQuery.queryKey, "scope-history", type, id],
    queryFn: async () =>
      getJson(`${recordPath(type, id)}/scope-history`, scopeHistorySchema),
  });

export const changeRemovalReason = (
  featureId: string,
  proposalId: string,
  request: RemovalReasonRequest,
): Promise<SavedPlan> =>
  sendJsonFor(
    "PUT",
    `${recordPath("feature", featureId)}/proposals/${encodeURIComponent(proposalId)}/removal-reason`,
    request,
    savedPlanSchema,
  );

// The names of the records given whose identifiers are given, in the records' order.
export const namesOf = (
  records: readonly { id: string; name: string }[],
  ids: readonly string[],
) => records.filter(({ id }) => ids.includes(id)).map(({ name }) => name);

export const isProposal = (record: PlanRecord): record is Proposal =>
  "removalReasons" in record;

const milestonesPath = (projectId: string) =>
  `/api/projects/${encodeURIComponent(projectId)}/milestones`;

export const changeMilestone = (
  milestone: Milestone,
  request: MilestoneRequest,
): Promise<SavedPlan> =>
  sendJsonFor(
    "PUT",
    `${milestonesPath(milestone.projectId)}/${encodeURIComponent(milestone.id)}`,
    request,
    savedPlanSchema,
  );

export const removeMilestone = (milestone: Milestone): Promise<PlanAnswer> =>
  sendDeleteFor(
    `${milestonesPath(milestone.projectId)}/${encodeURIComponent(milestone.id)}`,
    planAnswerSchema,
  );

// Every milestone of every project.
export const allMilestones = (plan: Pick<ProjectPlan, "projects">) =>
  plan.projects.flatMap((project) => project.milestones);

type PlanLists = Pick<
  ProjectPlan,
  "customers" | "projects" | "proposals" | "features" | "activities"
>;

// A record named with its ID first, where it has one, such as P-2001 Crane Control.
export const identifiedLabel = ({
  externalId,
  name,
}: {
  name: string;
  externalId?: string | null;
}) => (externalId == null ? name : `${externalId} ${name}`);

// A milestone named with its project, ID first, as beside records of other kinds.
export const milestoneLabel = (
  milestone: { name: string },
  project: { name: string; externalId?: string | null },
) => `${milestone.name} of ${identifiedLabel(project)}`;

// Every release, named with its schedule, as beside records of other kinds.
export const scheduledReleases = (streams: readonly ReleaseStream[]) =>
  streams.flatMap((stream) =>
    stream.releases.map((release) => ({
      stream,
      release,
      name: withSchedule(stream, release.name),
    })),
  );

// What an activity is of in a decision. "a release" is only this page's stand-in until the streams
// are read; the server always names an activity's release with its schedule.
const activityOwner = (activity: Activity, streams: readonly ReleaseStream[]) =>
  activityOwnerSubject(
    activity,
    (releaseId) =>
      scheduledReleases(streams).find(({ release }) => release.id === releaseId)
        ?.name ?? unseenRelease,
  );

// Every customer, proposal, project, milestone, feature, and activity, named as decisions name
// them, and as the Drafts table names them.
export function listedPlanRecords(
  plan: PlanLists,
  streams: readonly ReleaseStream[],
): {
  kind: PlanRecordKind;
  record: PlanRecord;
  subject: string;
  // The record's name as a table names it, with its project's for a milestone.
  name: string;
}[] {
  return [
    ...plan.features.map((record) => ({
      kind: "feature" as const,
      record,
      subject: projectSubjects.feature(record.name),
      name: record.name,
    })),
    ...plan.customers.map((record) => ({
      kind: "customer" as const,
      record,
      subject: projectSubjects.customer(record.name),
      name: record.name,
    })),
    ...plan.proposals.map((record) => ({
      kind: "proposal" as const,
      record,
      subject: projectSubjects.proposal(record.name),
      name: identifiedLabel(record),
    })),
    ...plan.projects.flatMap((project) => [
      {
        kind: "project" as const,
        record: project,
        subject: projectSubjects.project(project.name),
        name: identifiedLabel(project),
      },
      ...project.milestones.map((record) => ({
        kind: "milestone" as const,
        record,
        subject: projectSubjects.milestone(record.name, project.name),
        name: milestoneLabel(record, project),
      })),
    ]),
    ...plan.activities.map((record) => ({
      kind: "activity" as const,
      record,
      subject: projectSubjects.activity(
        record.name,
        activityOwner(record, streams),
      ),
      name: record.name,
    })),
  ];
}

const planRecordsOf = (
  plan: PlanLists,
): Readonly<Record<PlanRecordKind, readonly PlanRecord[]>> => ({
  customer: plan.customers,
  project: plan.projects,
  proposal: plan.proposals,
  milestone: allMilestones(plan),
  feature: plan.features,
  activity: plan.activities,
});

export function planRecordOf(
  plan: PlanLists,
  id: string | undefined,
): PlanRecord | undefined {
  if (id === undefined) return undefined;
  for (const records of Object.values(planRecordsOf(plan))) {
    const found = records.find((record) => record.id === id);
    if (found !== undefined) return found;
  }
  return undefined;
}

export const holdsPlanRecord = (plan: PlanLists, id: string) =>
  planRecordOf(plan, id) !== undefined;

export const planNodes = (
  plan: PlanLists,
  streams: readonly ReleaseStream[],
): RecordNode[] =>
  listedPlanRecords(plan, streams).map(({ kind, record, subject }) =>
    recordNode(kind, record, subject),
  );

// The columns added to each table of the plan.
export const planColumnsByTable = (plan: PlanColumnsHeld) =>
  planTables.map((table) => ({ table, columns: planColumnsIn(plan, table) }));

// The columns added to every table of the plan, and the lists they draw on.
export function allPlanColumns(
  plan: PlanColumnsHeld,
): Pick<PlanColumns, "fields" | "lists"> {
  const columns = planColumnsByTable(plan).map(({ columns }) => columns);
  return {
    fields: columns.flatMap(({ fields }) => fields),
    lists: [
      ...new Map(
        columns.flatMap(({ lists }) => lists).map((list) => [list.id, list]),
      ).values(),
    ],
  };
}

export const projectTabs = [
  "projects",
  "proposals",
  "customers",
  "milestones",
] as const;

export type ProjectTab = (typeof projectTabs)[number];

// What the plan's page shows: one of the Projects page's tabs, or the Features page.
export type PlanTab = ProjectTab | "features" | "activities";

// The Projects page's address for a tab, with a record's details open if one is named.
const projectsTabSearch = (next: ProjectTab, record?: string) => ({
  ...(next === "projects" ? {} : { tab: next }),
  ...(record === undefined ? {} : { open: record }),
});

// The address of one of the plan's pages or tabs, with a record's details open if one is named.
export const planAddress = (next: PlanTab, record?: string) => {
  if (next === "features") {
    return { to: "/features" as const, search: { open: record } };
  }
  if (next === "activities") {
    return { to: "/activities" as const, search: { open: record } };
  }
  return { to: "/projects" as const, search: projectsTabSearch(next, record) };
};

export type PlanRecord =
  Customer | Project | Proposal | Milestone | Feature | Activity;
// Planned work, a feature or an activity, which alone holds Staffed.
export const isPlanned = (record: PlanRecord): record is Feature | Activity =>
  "featureTeamId" in record;

// The records of each table taking added columns, which hold those columns' values.
export interface ValuedRecords {
  features: Feature;
  activities: Activity;
  proposals: Proposal;
  projects: Project;
  customers: Customer;
  milestones: Milestone;
}

export type PlanRecordKind = keyof PlanAddingRequests;

export type { MilestoneAdding } from "@fathom/shared";

// What the tables offer: people as owners, the plan's records, and the statuses.
export interface TableChoices {
  people: Choice[];
  customers: readonly Customer[];
  proposals: readonly Proposal[];
  projects: readonly Project[];
  features: readonly Feature[];
  statuses: Choice[];
  // In their list's order, each with its meaning.
  featureStatuses: Choice[];
  // Each in its list's order.
  priorities: Choice[];
  sizes: Choice[];
  risks: Choice[];
  featureTeams: Choice[];
  featureTeamColours: ReadonlyMap<string, string | null>;
  // Every cycle a feature can target.
  cycles: Choice[];
  // The release each of those cycles is in, by its choice.
  releaseOfCycle: Map<string, ReleaseGroup>;
  // Every kept release's group, by its identifier.
  releaseById: ReadonlyMap<string, ReleaseGroup>;
  // The streams those cycles are in, whose months a team size is worked out over.
  streams: readonly ReleaseStream[];
  // What team sizes are worked out from, for a reader who sees them.
  teamSize?: TeamSizeSettings | undefined;
  // The same choices as they are live, and the drafts renaming the records the tables name, or moving
  // them between releases, for a page showing drafts beside live.
  live?: TableChoices | undefined;
  renamings?: ReadonlyMap<string, Renaming> | undefined;
  releaseChanges?: ReadonlyMap<string, Renaming> | undefined;
  // Every release an activity can belong to, each named with its schedule.
  releases: Choice[];
  // The activities, for a page whose role sees them.
  activities?: readonly Activity[] | undefined;
  // The records of the tables other than the plan's own a Record column may link to.
  linked?: LinkableRecords | undefined;
  // The words of the linked tables' columns the lookups show.
  lookups?: LookupTexts | undefined;
  featureColumns: PlanColumns;
  activityColumns: PlanColumns;
  proposalColumns: PlanColumns;
  projectColumns: PlanColumns;
  customerColumns: PlanColumns;
  milestoneColumns: PlanColumns;
  // The records with their drafts, whatever the view, which mark the records each lists, or the
  // features a project or proposal names, as each draft adds or takes them away.
  drafted: {
    projects: readonly Project[];
    proposals: readonly Proposal[];
    features: readonly Feature[];
  };
  // The conversions between units of effort, where the page has them, without which effort is
  // offered in hours alone.
  effortConversions?: EffortConversions | undefined;
}

// A cycle a feature targets, as a value in a cell.
export const cycleChoiceId = (streamId: string, startsOn: string) =>
  `${streamId} ${startsOn}`;

// The stream and first day of the cycle a cell holds, each null for a feature in Later.
export function targetOf(chosen: string | undefined): {
  targetStreamId: string | null;
  targetCycle: string | null;
} {
  const [targetStreamId = null, targetCycle = null] = chosen?.split(" ") ?? [];
  return { targetStreamId, targetCycle };
}

// A stream's cycles a feature can name, by date: those of a retired stream are kept to name what
// targets them, and offered to nothing new.
function namedCycles(stream: ReleaseStream) {
  const drafted = new Set(stream.cycles.map(({ startsOn }) => startsOn));
  return [
    ...stream.cycles.map((cycle) => ({ cycle, retired: stream.retired })),
    // Cycles only as they are live are kept to name what is on them until a draft is approved.
    ...(stream.liveCycles ?? [])
      .filter(({ startsOn }) => !drafted.has(startsOn))
      .map((cycle) => ({ cycle, retired: true })),
  ].sort((a, b) => a.cycle.startsOn.localeCompare(b.cycle.startsOn));
}

// Every stream's cycles, each named with its stream, streams in their order and cycles by date.
export const cycleChoices = (streams: readonly ReleaseStream[]): Choice[] =>
  streams.flatMap((stream) =>
    namedCycles(stream).map(({ cycle, retired }) =>
      choice(
        cycleChoiceId(stream.id, cycle.startsOn),
        withSchedule(stream, cycle.name),
        retired,
      ),
    ),
  );

// Every stream's cycles' own names, by their choices.
export const cycleNames = (
  streams: readonly ReleaseStream[],
): ReadonlyMap<string, string> =>
  new Map(
    streams.flatMap((stream) =>
      namedCycles(stream).map(({ cycle }) => [
        cycleChoiceId(stream.id, cycle.startsOn),
        cycle.name,
      ]),
    ),
  );

// The release, or a stream's cycles in none, that features are grouped under, in order of rank: its
// key, which starts with its stream's, its heading, and its name.
export interface ReleaseGroup {
  key: string;
  label: string;
  rank: number;
  name: string;
  // The day the release ships; none for a stream's cycles in no release.
  shipsOn?: string | undefined;
  // The release's colour; none for a stream's cycles in no release.
  colour: string | null;
}

// What a schedule's cycles in no release are called.
export const unreleasedName = "Not released yet";

export const releaseGroupKey = (streamId: string, releaseId: string | null) =>
  `${streamId} ${releaseId ?? "unreleased"}`;

// The stream whose release, or cycles in none, a release group's key names.
// The stream a release is in, as a list: empty for a release no stream holds.
export const streamsOfRelease = (
  streams: readonly ReleaseStream[],
  releaseId: string,
): string[] =>
  streams
    .filter(({ releases }) => releases.some(({ id }) => id === releaseId))
    .map(({ id }) => id);

export const streamOfReleaseGroup = (key: string): string =>
  key.slice(0, key.indexOf(" "));

// The day a release ships, as its heading reads it, kept whole on one line.
export const shipsWords = (day: string): string =>
  wholeDay(`ships ${formatDay(day)}`);

// The release each cycle a feature can target is in, by the cycle's choice: every stream's
// releases, streams in their order and releases by date, each named with its stream and the day it
// ships, then each stream's cycles in no release, as Not released yet.
export const releaseOfCycle = (
  streams: readonly ReleaseStream[],
): Map<string, ReleaseGroup> => releaseGroups(streams).ofCycle;

// The groups releaseOfCycle places the cycles in, and every kept release's group by its id, even
// one whose cycles an earlier release holds.
export function releaseGroups(streams: readonly ReleaseStream[]): {
  ofCycle: Map<string, ReleaseGroup>;
  ofRelease: Map<string, ReleaseGroup>;
} {
  const releases = streams.flatMap((stream) =>
    keptReleases(stream)
      .sort((a, b) => a.firstCycle.localeCompare(b.firstCycle))
      .map((release) => ({ stream, release })),
  );
  const groups = new Map<string, ReleaseGroup>();
  const place = (
    stream: ReleaseStream,
    group: ReleaseGroup,
    holds: (startsOn: string) => boolean,
  ) => {
    for (const { cycle } of namedCycles(stream)) {
      const id = cycleChoiceId(stream.id, cycle.startsOn);
      if (!groups.has(id) && holds(cycle.startsOn)) groups.set(id, group);
    }
  };
  const ofRelease = new Map<string, ReleaseGroup>();
  releases.forEach(({ stream, release }, rank) => {
    const shipsOn = releaseDate(stream, release);
    const name = withSchedule(stream, release.name);
    const group = {
      key: releaseGroupKey(stream.id, release.id),
      label: shipsOn === undefined ? name : `${name}, ${shipsWords(shipsOn)}`,
      rank,
      name,
      shipsOn,
      colour: shownColour(release.colour),
    };
    ofRelease.set(release.id, group);
    place(stream, group, (startsOn) => includesCycle(release, startsOn));
  });
  streams.forEach((stream, order) => {
    const name = withSchedule(stream, unreleasedName);
    place(
      stream,
      {
        key: releaseGroupKey(stream.id, null),
        label: name,
        rank: releases.length + order,
        name,
        colour: null,
      },
      () => true,
    );
  });
  return { ofCycle: groups, ofRelease };
}

export const tableChoices = (
  plan: PlanLists & PlanColumnsHeld,
  picks: PlanChoices,
  streams: readonly ReleaseStream[],
  effortConversions?: EffortConversions,
  show: Show = "both",
): TableChoices => {
  const shown = streamsShown(streams, show);
  const { ofCycle, ofRelease } = releaseGroups(shown);
  return {
    people: asChoices(picks.owners),
    statuses: asChoices(picks.statuses),
    featureStatuses: picks.featureStatuses.map(
      ({ id, name, retired, meaning }) => ({
        ...choice(id, name, retired),
        meaning,
      }),
    ),
    priorities: asChoices(picks.priorities),
    sizes: asChoices(picks.sizes),
    risks: asChoices(picks.risks),
    featureTeams: asChoices(picks.featureTeams),
    featureTeamColours: new Map(
      picks.featureTeams.map(({ id, colour }) => [id, colour]),
    ),
    cycles: cycleChoices(shown),
    releaseOfCycle: ofCycle,
    releaseById: ofRelease,
    streams: shown,
    teamSize: picks.teamSize,
    releases: scheduledReleases(shown).map(({ stream, release, name }) =>
      choice(release.id, name, stream.retired),
    ),
    customers: plan.customers.map((record) => recordNamedIn(record, show)),
    proposals: plan.proposals.map((record) => recordNamedIn(record, show)),
    projects: plan.projects.map((record) => recordNamedIn(record, show)),
    features: plan.features.map((record) => recordNamedIn(record, show)),
    featureColumns: plan.featureColumns,
    activityColumns: plan.activityColumns,
    proposalColumns: plan.proposalColumns,
    projectColumns: plan.projectColumns,
    customerColumns: plan.customerColumns,
    milestoneColumns: plan.milestoneColumns,
    drafted: {
      projects: plan.projects,
      proposals: plan.proposals,
      features: plan.features,
    },
    effortConversions,
  };
};

// What a plan table's team sizes and end dates work from, where the page has the planning settings
// and the schedules, and the reader sees the settings.
export const teamSourcesOf = ({
  teamSize,
  streams,
}: Partial<Pick<TableChoices, "teamSize" | "streams">>) =>
  teamSize === undefined || streams === undefined
    ? undefined
    : { settings: teamSize, streams };
