// SPDX-License-Identifier: Apache-2.0

// The settings the Projects, Features and Activities pages share one component by.

import {
  type Customer,
  type DecidedKind,
  type ClassAccess,
  type Permission,
  type PlanColumnsHeld,
  planColumnsIn,
  type PlanMode,
  type PlanTable,
  tableRecordKinds,
  type Project,
  type ProjectPlan,
} from "@fathom/shared";
import type { ActivitiesOf } from "./activity-list.tsx";
import type { BoardPlace } from "./feature-board-view.tsx";
import { withPlanColumns } from "./plan-record-changes.ts";
import type { FeatureNamer, PlanTab } from "./projects.ts";
import type { LinkedColumn } from "./record-table.ts";
import type { ChangeView } from "./table-view-changes.ts";
import type { View } from "./table-view.ts";

// What sets each of the plan's pages apart.
export const planPages = {
  projects: {
    title: "Projects",
    tabbed: true,
    loadsStreams: false,
    loadsEffort: false,
    mayEdit: (plan: ProjectPlan) => plan.canEdit,
  },
  features: {
    title: "Features",
    tabbed: false,
    loadsStreams: true,
    loadsEffort: true,
    mayEdit: (plan: ProjectPlan) => plan.canEditFeatures,
  },
  activities: {
    title: "Activities",
    tabbed: false,
    loadsStreams: true,
    loadsEffort: true,
    mayEdit: (plan: ProjectPlan) => plan.canEditFeatures,
  },
};

// A table of the plan whose columns can be added to, shown on the tab of the same name, with the
// kind of record it holds.
export const planColumnTable = <Table extends PlanTable>(table: Table) => ({
  table,
  // The table is typed as one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  kind: tableRecordKinds[table],
  columns: (plan: ProjectPlan) => planColumnsIn(plan, table),
  withColumns: withPlanColumns(table),
});

export type PlanColumnTable<Table extends PlanTable = PlanTable> = ReturnType<
  typeof planColumnTable<Table>
>;

// The tables whose records a tab's other forms add or change, beside its own: New customer under a
// project's or a proposal's details, a project's milestones, and New project from a new milestone.
const tablesInForms: Readonly<Record<PlanTab, readonly PlanTable[]>> = {
  features: [],
  activities: [],
  projects: ["customers", "milestones"],
  proposals: ["customers"],
  customers: [],
  milestones: ["projects"],
};

// The columns added to those tables.
export const fieldsInForms = (plan: PlanColumnsHeld, tab: PlanTab) =>
  // The tab is always one of the fixed tabs.
  // eslint-disable-next-line security/detect-object-injection
  tablesInForms[tab].flatMap((table) => planColumnsIn(plan, table).fields);

// What the plan's pages are given.
export interface ProjectsPageProps {
  // The role's permissions, which decide the tables a new column may link to.
  permissions?: readonly Permission[];
  // What the role sees, which decides the discussions it reads.
  access: ClassAccess;
  // An added column a link opens, whose menu the table opens with open.
  linkedColumn?: LinkedColumn | undefined;
  tab: PlanTab;
  // Shows another of the plan's pages or tabs, with a record's details open if one is named.
  onTab?: (tab: PlanTab, open?: string) => void;
  // The kinds of draft the user's role approves and rejects.
  approves?: readonly DecidedKind[];
  // Whether the user may add and change the columns on the table shown, where it takes them.
  canEditColumns?: boolean;
  // Whether the user may set a feature's feature team.
  editsFeatureTeams?: boolean;
  view: View;
  onView: ChangeView;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  canShareViews?: boolean;
  // The record whose details are shown beside the table, by its identifier.
  open?: string | undefined;
  onOpen?: (id: string | undefined) => void;
  // Shows the Milestones tab with only a project's milestones.
  onMilestonesOf?: (project: Project) => void;
  // Shows Features with only those a project or proposal names.
  onFeaturesOf?: (namer: FeatureNamer) => void;
  // Shows Features with every feature a customer gets or asks for.
  onCustomerFeatures?: (customer: Customer) => void;
  // Whether the reader sees features, without which Customers has no Features column.
  seesFeatures?: boolean;
  // Shows a release stream on Releases, with its releases and cycles.
  onReleaseStream?: (streamId: string) => void;
  // Set for a role that sees activities: shows a project's on Activities.
  activitiesOf?: Pick<ActivitiesOf, "showAll"> | undefined;
  // Whether the page shows its table, Features' board or the table's timeline, and switching
  // between them.
  mode?: PlanMode | undefined;
  onMode?: ((mode: PlanMode) => void) | undefined;
  // Where Features' board is.
  board?: {
    place: BoardPlace;
    onPlace: (place: BoardPlace) => void;
  };
}
