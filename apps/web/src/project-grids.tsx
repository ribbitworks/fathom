// SPDX-License-Identifier: Apache-2.0

// The Projects page's tables, customers, projects, proposals and milestones, each on the shared
// table.

import { activitiesColumn, activitiesColumnKey } from "./activity-list.tsx";
import { activityColumns } from "./activity-table.tsx";
import {
  type Activity,
  type Customer,
  customerFeatures,
  customerKeptBy,
  projectKeptBy,
  proposalKeptBy,
  customerColumnKeys,
  type CustomerRequest,
  type Feature,
  featuresEffort,
  type Milestone,
  milestoneColumnKeys,
  milestoneDayFields,
  planColumnNames,
  planIdNames,
  type Project,
  projectColumnKeys,
  type ProjectRequest,
  projectLengths,
  type Proposal,
  proposalColumnKeys,
  type ProposalRequest,
  shownColumnNames,
} from "@fathom/shared";
import { Menu } from "@mantine/core";
import type { AddedColumns } from "./added-columns.ts";
import type { DraftField } from "./draft-details.tsx";
import type { EffortStandIn } from "./effort-column.tsx";
import { featureColumns } from "./feature-table.tsx";
import { estimateColumn } from "./planning-columns.tsx";
import {
  type MilestoneAdding,
  type PlanRecord,
  type PlanRecordKind,
  type TableChoices,
  teamSourcesOf,
} from "./projects.ts";
import { isPending } from "./grid-drafts.ts";
import { notYetLive, partsMark } from "./draft-marks.ts";
import { cellKinds } from "./cell-kinds.tsx";
import { ownChangesOf } from "./live-records.ts";
import {
  choicesAs,
  customersColumn,
  draftFieldsOf,
  field,
  firstStatus,
  idColumn,
  livePlanRecords,
  inGroupsThenAdded,
  nameColumn,
  namersColumn,
  newKind,
  ownerColumn,
  pickedColumn,
  type PlanChange,
  planTable,
  projectColumn,
  keptMilestonesReason,
  removeTurnedOffBy,
  savedKind,
  valuedRequest,
  wordsOf,
  workedOutColumn,
} from "./plan-table.tsx";
import { withOwnDrafts } from "./live-records.ts";
import { recordMenu } from "./row-menus.tsx";
import { ShowOnItem } from "./record-detail-row.tsx";
import {
  type Column,
  type ColumnGroup,
  type RecordTable,
  type ShowOn,
} from "./record-table.ts";

// A table's own columns in its details' groups' order, then those added to it.
const thenAdded = <Rec extends PlanRecord>(
  builtIn: readonly Column<Rec, PlanChange>[],
  groups: readonly ColumnGroup[],
  shown: AddedColumns,
  choices: Pick<TableChoices, "effortConversions" | "lookups"> &
    Partial<Pick<TableChoices, "teamSize" | "streams">>,
  standIn?: EffortStandIn,
) => {
  const team = teamSourcesOf(choices);
  return inGroupsThenAdded(builtIn, groups, {
    ...shown,
    conversions: choices.effortConversions,
    lookups: choices.lookups,
    team:
      team === undefined || standIn === undefined
        ? team
        : { ...team, standInEffort: standIn.hoursIn },
  });
};

// A customer's columns in the headed groups its details show them in, as a feature's are.
export const customerColumnGroups: readonly ColumnGroup[] = [
  { title: "Details", keys: customerColumnKeys },
  { title: "Commitments", keys: ["projectIds", "proposalIds", "featureIds"] },
];

const customerOwnColumns = (): Column<Customer, PlanChange>[] => [
  nameColumn(),
  field<Customer>("description", planColumnNames.description, "text", {
    maxLength: projectLengths.customerDescription,
  }),
  field<Customer>("note", planColumnNames.note, "note"),
];

// The plan's records as a customer's columns read them.
interface CustomerChoices extends Pick<
  TableChoices,
  | "projects"
  | "proposals"
  | "features"
  | "drafted"
  | "renamings"
  | "customerColumns"
  | "effortConversions"
> {
  live?: CustomerChoices | undefined;
}

// The features each customer gets, worked out once for each customer while the table's columns
// last, since sorting reads each cell many times.
function customerFeaturesOf(choices: CustomerChoices) {
  const worked = new Map<string, readonly Feature[]>();
  return (customer: Customer) => {
    const known = worked.get(customer.id);
    if (known !== undefined) return known;
    const gets = customerFeatures(choices, customer.id);
    worked.set(customer.id, gets);
    return gets;
  };
}

// A customer's columns: its own, then the projects and proposals naming it, each marked with its own
// draft, and the features it gets, worked out from their links, in its details' order, then those
// added to Customers. Features shows only to those who see features.
export function customerColumns(
  choices: CustomerChoices,
  seesFeatures: boolean,
  shown: AddedColumns = choices.customerColumns,
): Column<Customer, PlanChange>[] {
  const featuresOf = customerFeaturesOf(choices);
  return thenAdded(
    [
      ...customerOwnColumns(),
      {
        ...namersColumn<Customer>(
          "projectIds",
          planColumnNames.projectIds,
          choices.projects,
          choices.drafted.projects,
          "customerIds",
        ),
        readOnly: true,
      },
      {
        ...namersColumn<Customer>(
          "proposalIds",
          planColumnNames.proposalIds,
          choices.proposals,
          choices.drafted.proposals,
          "customerIds",
        ),
        readOnly: true,
      },
      ...(seesFeatures
        ? [
            workedOutColumn<Customer>(
              "featureIds",
              planColumnNames.featureIds,
              choices.features,
              featuresOf,
            ),
          ]
        : []),
    ],
    customerColumnGroups,
    shown,
    choices,
  );
}

export function customerTable(
  choices: CustomerChoices,
  {
    seesFeatures,
    onOpen,
    onFeatures,
  }: {
    seesFeatures: boolean;
    onOpen?: ((customer: Customer) => void) | undefined;
    // Opens Features with every feature the customer gets or asks for.
    onFeatures?: ((customer: Customer) => void) | undefined;
  },
): RecordTable<Customer, PlanChange, CustomerRequest> {
  return planTable<Customer, CustomerRequest>({
    type: "customer",
    ...wordsOf("customers"),
    renamings: choices.renamings,
    columns: (shown, asLive) =>
      customerColumns(choicesAs(choices, asLive), seesFeatures, shown),
    request: (changes) => valuedRequest(changes) as CustomerRequest,
    showDetails: onOpen,
    menuItems: recordMenu<Customer>([["Show all features", onFeatures]]),
    removeTurnedOff: (customer) =>
      removeTurnedOffBy(customerKeptBy(choices, customer.id), "customer"),
  });
}

// The columns of a project's dates, which follow from its milestones.
export const projectDateColumns: readonly [keyof Project["dates"], string][] = [
  ["first", shownColumnNames.first],
  ["last", shownColumnNames.last],
  ["nextDelivery", shownColumnNames.nextDelivery],
];

export const dayOrEmpty = (day: string | null) => day ?? "";

// The drafts of a project's milestones that may move its dates: those adding or removing one, or
// changing a field the dates are worked out from.
const movingDrafts = (project: Project) =>
  project.milestones.flatMap(({ draft }) =>
    draft !== undefined &&
    (draft.action !== "changed" ||
      draft.changed.some((key) =>
        (milestoneDayFields as readonly string[]).includes(key),
      ))
      ? [draft]
      : [],
  );

export function projectDateColumn(
  key: keyof Project["dates"],
  label: string,
): Column<Project, PlanChange> {
  // The key is always one of the fixed dates.
  // eslint-disable-next-line security/detect-object-injection
  const dayIn = (dates: Project["dates"]) => dates[key];
  const drafted = (project: Project) => dayIn(project.dates);
  const liveDay = (project: Project) =>
    dayIn(project.liveDates ?? project.dates);
  const column: Column<Project, PlanChange> = {
    ...field<Project>(key, label, "date", { readOnly: true }),
    value: (project) => dayOrEmpty(drafted(project)),
    live: (_draft, project) =>
      project === undefined ? "" : dayOrEmpty(liveDay(project)),
    // Its milestones' drafts move it, never the project's own.
    changedElsewhere: (project) => {
      const live = liveDay(project);
      const draft = partsMark(movingDrafts(project));
      return notYetLive(project.draft) ||
        live === drafted(project) ||
        draft === undefined
        ? undefined
        : {
            draft,
            by: undefined,
            live: undefined,
            was: cellKinds.date.inWords(column, dayOrEmpty(live)),
          };
    },
    change: () => ({}),
  };
  return column;
}

// A project's own columns, in the one group its details show them in, before those added to it.
export const projectColumnGroups: readonly ColumnGroup[] = [
  {
    title: "Details",
    keys: [
      ...projectColumnKeys,
      activitiesColumnKey,
      ...projectDateColumns.map(([key]) => key),
    ],
  },
];

// A project's columns, then those added to Projects.
export function projectColumns(
  choices: TableChoices,
  shown: AddedColumns = choices.projectColumns,
): Column<Project, PlanChange>[] {
  const builtIn: Column<Project, PlanChange>[] = [
    nameColumn(),
    idColumn<Project>(planIdNames.project),
    ownerColumn<Project>(choices.people),
    customersColumn<Project>(choices.customers, choices.drafted.projects),
    pickedColumn<Project>(
      "proposalIds",
      planColumnNames.proposalIds,
      withOwnDrafts(choices.proposals, choices.drafted.proposals),
      choices.drafted.projects,
    ),
    pickedColumn<Project>(
      "featureIds",
      planColumnNames.featureIds,
      withOwnDrafts(choices.features, choices.drafted.features),
      choices.drafted.projects,
    ),
    ...projectActivitiesColumn(choices.activities),
    ...projectDateColumns.map(([key, label]) => projectDateColumn(key, label)),
  ];
  return thenAdded(builtIn, projectColumnGroups, shown, choices);
}

// A project's activities, for a role that sees them.
const projectActivitiesColumn = (
  activities: readonly Activity[] | undefined,
): Column<Project, PlanChange>[] =>
  activities === undefined
    ? []
    : [
        activitiesColumn<Project, PlanChange>(
          activities,
          "projectId",
          ({ id }) => id,
        ),
      ];

// What a project's or proposal's menu opens: its details, and the features it names, on Features.
interface NamerMenu<Rec> {
  onOpen?: ((record: Rec) => void) | undefined;
  onFeatures?: ((record: Rec) => void) | undefined;
}

export function projectTable(
  choices: TableChoices,
  {
    onOpen,
    onMilestones,
    onFeatures,
    showOn,
  }: NamerMenu<Project> & {
    onMilestones?: ((project: Project) => void) | undefined;
    // Where the project's activities show, for a role that sees them.
    showOn?: ((project: Project) => ShowOn | undefined) | undefined;
  } = {},
): RecordTable<Project, PlanChange, ProjectRequest> {
  const listed = recordMenu<Project>([
    ["Show on Milestones", onMilestones],
    ["Show on Features", onFeatures],
  ]);
  return planTable<Project, ProjectRequest>({
    type: "project",
    renamings: choices.renamings,
    ...wordsOf("projects"),
    columns: (shown, asLive) =>
      projectColumns(choicesAs(choices, asLive), shown),
    request: (changes) => valuedRequest(changes) as ProjectRequest,
    showDetails: onOpen,
    removeTurnedOff: (project) =>
      removeTurnedOffBy(
        projectKeptBy({ activities: choices.activities ?? [] }, project.id),
        "project",
      ) ?? keptMilestonesReason(project.milestones),
    menuItems: (project) =>
      !isPending(project) && (
        <>
          {listed(project)}
          <ShowOnItem showOn={showOn?.(project)} />
        </>
      ),
  });
}

// Where a proposal's features show: on Features, filtered to it, while it names any, where the
// page can show them.
const featuresShowOn = (
  onFeatures: ((proposal: Proposal) => void) | undefined,
  proposal: Proposal,
): ShowOn | undefined =>
  onFeatures === undefined || proposal.featureIds.length === 0
    ? undefined
    : {
        page: "Features",
        onShow: () => {
          onFeatures(proposal);
        },
      };

// A proposal's own columns, in the one group its details show them in, before those added to it.
export const proposalColumnGroups: readonly ColumnGroup[] = [
  { title: "Details", keys: proposalColumnKeys },
];

// A proposal's features' total effort, which stands in for Effort nobody typed, and each feature's
// own.
function featuresStandIn(features: readonly Feature[]): EffortStandIn {
  const byId = new Map(features.map((feature) => [feature.id, feature]));
  // Kept per proposal, as a filled-in cell reads its hours, its amount and its parts.
  const worked = new WeakMap<object, ReturnType<typeof featuresEffort>>();
  const effortOf = (holder: object) => {
    let effort = worked.get(holder);
    if (effort === undefined) {
      effort = featuresEffort(
        (holder as Pick<Proposal, "featureIds">).featureIds,
        byId,
      );
      worked.set(holder, effort);
    }
    return effort;
  };
  return {
    hoursIn: (holder) => effortOf(holder).hours,
    from: planColumnNames.featureIds,
    parts: (holder) => effortOf(holder).parts,
  };
}

// A proposal's columns, then those added to Proposals; its Features shows on Features, filtered to
// it, while it names any.
export function proposalColumns(
  choices: TableChoices,
  onFeatures?: (proposal: Proposal) => void,
  shown: AddedColumns = choices.proposalColumns,
): Column<Proposal, PlanChange>[] {
  const standIn = featuresStandIn(choices.features);
  const builtIn: Column<Proposal, PlanChange>[] = [
    nameColumn(),
    idColumn<Proposal>(planIdNames.proposal),
    field<Proposal>("link", planColumnNames.link, "link"),
    ownerColumn<Proposal>(choices.people),
    customersColumn<Proposal>(choices.customers, choices.drafted.proposals),
    {
      ...field<Proposal>("statusId", planColumnNames.statusId, "choice", {
        required: true,
        choices: choices.statuses,
      }),
      // A new proposal starts in the first status offered.
      newRowValue: () => firstStatus(choices.statuses),
    },
    {
      ...pickedColumn<Proposal>(
        "featureIds",
        planColumnNames.featureIds,
        withOwnDrafts(choices.features, choices.drafted.features),
        choices.drafted.proposals,
      ),
      chooseWords: "Choose features",
      showOn: (proposal: Proposal) => featuresShowOn(onFeatures, proposal),
    },
    estimateColumn<Proposal>(choices.effortConversions, {
      addedUpAtFirst: false,
      standIn,
    }),
  ];
  return thenAdded(builtIn, proposalColumnGroups, shown, choices, standIn);
}

export function proposalTable(
  choices: TableChoices,
  { onOpen, onFeatures }: NamerMenu<Proposal> = {},
): RecordTable<Proposal, PlanChange, ProposalRequest> {
  return planTable<Proposal, ProposalRequest>({
    type: "proposal",
    renamings: choices.renamings,
    ...wordsOf("proposals"),
    columns: (shown, asLive) =>
      proposalColumns(choicesAs(choices, asLive), onFeatures, shown),
    request: (changes) => valuedRequest(changes) as ProposalRequest,
    showDetails: onOpen,
    removeTurnedOff: (proposal) =>
      removeTurnedOffBy(proposalKeptBy(choices, proposal.id), "proposal"),
    menuItems: (proposal) =>
      !isPending(proposal) && (
        <ShowOnItem showOn={featuresShowOn(onFeatures, proposal)} />
      ),
  });
}

// What a milestone's columns are made from.
export interface MilestoneChoices extends Pick<
  TableChoices,
  "projects" | "milestoneColumns" | "effortConversions" | "renamings"
> {
  live?: MilestoneChoices | undefined;
}

export const milestoneColumnGroups: readonly ColumnGroup[] = [
  { title: "Details", keys: milestoneColumnKeys },
];

// A milestone's columns, then those added to Milestones.
export function milestoneColumns(
  choices: MilestoneChoices,
  filteredTo?: string,
  shown: AddedColumns = choices.milestoneColumns,
): Column<Milestone, PlanChange>[] {
  const builtIn: Column<Milestone, PlanChange>[] = [
    field<Milestone>("name", planColumnNames.name, "text", {
      required: true,
      maxLength: projectLengths.name,
    }),
    {
      ...projectColumn<Milestone>(choices.projects, { required: true }),
      readOnlyOn: (kind) => kind === savedKind,
      ...(filteredTo === undefined ? {} : { newRowValue: () => [filteredTo] }),
    },
    {
      ...field<Milestone>("date", planColumnNames.date, "date", {
        required: true,
      }),
      // An empty one asks for a date, as Due needed would not read as a request.
      choiceNoun: "date",
      // Offered in Metrics, though required, as a date always counts by month there.
      breaksDown: true,
    },
    field<Milestone>(
      "customerDelivery",
      planColumnNames.customerDelivery,
      "flag",
    ),
  ];
  return thenAdded(builtIn, milestoneColumnGroups, shown, choices);
}

export function milestoneTable(
  choices: MilestoneChoices,
  filteredTo: string | undefined,
  {
    onOpen,
    onProject,
  }: {
    onOpen?: ((milestone: Milestone) => void) | undefined;
    onProject?: ((milestone: Milestone) => void) | undefined;
  } = {},
): RecordTable<Milestone, PlanChange, MilestoneAdding> {
  return planTable<Milestone, MilestoneAdding>({
    type: "milestone",
    renamings: choices.renamings,
    ...wordsOf("milestones"),
    kinds: [newKind, savedKind],
    columns: (shown, asLive) =>
      milestoneColumns(choicesAs(choices, asLive), filteredTo, shown),
    request: (changes) =>
      valuedRequest([
        { customerDelivery: false },
        ...changes,
      ]) as MilestoneAdding,
    showDetails: onOpen,
    menuItems: (milestone) =>
      onProject !== undefined &&
      !isPending(milestone) && (
        <Menu.Item
          onClick={() => {
            onProject(milestone);
          }}
        >
          Show project
        </Menu.Item>
      ),
  });
}

// What a record's actions do to columns where no table shows them, such as from its details.
const ignoreColumn = () => undefined;
export const noColumnActions = {
  editColumn: ignoreColumn,
  discardColumn: ignoreColumn,
  resubmitColumn: ignoreColumn,
};

// What a plan record's draft changes itself, field by field, named and worded as its table shows
// them.
const draftColumns: Readonly<
  Record<
    PlanRecordKind,
    (choices: TableChoices) => readonly Column<never, PlanChange>[]
  >
> = {
  customer: (choices) => customerColumns(choices, false),
  project: (choices) => projectColumns(choices),
  proposal: (choices) => proposalColumns(choices),
  milestone: (choices) => milestoneColumns(choices),
  feature: (choices) => featureColumns(choices),
  activity: (choices) => activityColumns(choices),
};

export function planDraftFields(
  kind: PlanRecordKind,
  record: PlanRecord,
  choices: TableChoices,
): DraftField[] {
  if (record.draft === undefined) return [];
  // The kind is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  const columns = draftColumns[kind](choices);
  return ownChangesOf(
    draftFieldsOf(columns, record as never, record.draft as never),
    () => columns as readonly Column<PlanRecord, never>[],
    record,
    livePlanRecords,
  );
}
