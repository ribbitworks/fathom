// SPDX-License-Identifier: Apache-2.0

// Who sees, changes and decides the columns added to each table.

import { holdsAny, type Permission, type Tier } from "./access.ts";
import { capped, passesCap } from "./caps.ts";
import type { ColumnTable } from "./column-tables.ts";
import {
  type ClassAccess,
  editsClass,
  seesClass,
  seesHiringPlan,
} from "./data-classes.ts";
import type { ApprovePermission } from "./drafts.ts";
import {
  canBeRequired,
  canChangeOverTime,
  type FieldType,
  type LinkedTable,
} from "./people.ts";
import { mayEditPrivatePage } from "./private-pages.ts";
import type { RecordKeyKind } from "./record-keys.ts";

// What changing or deciding any table's columns also needs: the sight of people that General lists
// and columns take, since their values are people's details.
export const columnSight: Permission = "people:view";

// What sets apart the tables seen, edited and approved with the plan.
const planArea = {
  readWith: ["plan:view"],
  editWith: ["plan:edit"],
  approveWith: ["plan:approve"],
  generalOnly: true,
  newLists: true,
} as const;

// Any one permission in a list is enough. Changing a table's columns, or deciding their drafts, also
// needs columnSight. A column may draft a new list where the table's editors don't make them on
// Lists.
export const columnTablePolicies: Readonly<
  Record<
    ColumnTable,
    {
      name: string;
      readWith: readonly Permission[];
      editWith: readonly Permission[];
      approveWith: readonly [ApprovePermission, ...ApprovePermission[]];
      generalOnly: boolean;
      newLists: boolean;
      // Whether deciding its columns' drafts needs seeing the table too, where the areas that approve
      // them aren't the ones it is seen with.
      decidedIfSeen?: true;
      // Whether its records are added only in a dialog, which takes no note, so a note column there is
      // never required.
      addedInDialog?: true;
      // Whether its columns may keep their values over time, as a person's Position does.
      dated?: true;
    }
  >
> = {
  people: {
    name: "People",
    readWith: ["people:view"],
    editWith: ["people:edit"],
    approveWith: ["people:approve"],
    generalOnly: false,
    newLists: false,
    dated: true,
  },
  features: {
    name: "Features",
    readWith: ["features:view"],
    editWith: ["features:edit"],
    approveWith: ["features:approve"],
    generalOnly: true,
    newLists: true,
  },
  activities: {
    name: "Activities",
    readWith: ["features:view"],
    editWith: ["features:edit"],
    approveWith: ["features:approve"],
    generalOnly: true,
    newLists: true,
  },
  proposals: { name: "Proposals", ...planArea },
  projects: { name: "Projects", ...planArea },
  customers: { name: "Customers", ...planArea },
  milestones: { name: "Milestones", ...planArea },
  releases: {
    name: "Releases",
    readWith: ["features:view"],
    editWith: ["features:edit"],
    approveWith: ["features:approve"],
    generalOnly: true,
    newLists: true,
    addedInDialog: true,
  },
  schedules: {
    name: "Schedules",
    readWith: ["features:view", "configuration:view"],
    editWith: ["plan:edit", "configuration:edit"],
    approveWith: ["plan:approve", "configuration:approve"],
    generalOnly: true,
    newLists: true,
    decidedIfSeen: true,
    addedInDialog: true,
  },
};

// Whether a column of the type can be one that must be filled in on a table.
export const canBeRequiredOn = (table: ColumnTable, type: FieldType): boolean =>
  canBeRequired(type) &&
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  !(type === "note" && columnTablePolicies[table].addedInDialog === true);

// Whether a column of the type can keep its values over time on a table.
export const canChangeOverTimeOn = (
  table: ColumnTable,
  type: FieldType,
): boolean =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  columnTablePolicies[table].dated === true && canChangeOverTime(type);

// The table a new Record column on each table links to until another is chosen. The other tables'
// columns link to no table.
export const firstLinkedTables: Readonly<
  Partial<Record<ColumnTable, LinkedTable>>
> = {
  people: "people",
  features: "features",
  activities: "features",
};

// Whether permissions let a role see a table that can have columns added.
export const seesColumnTable = (
  permissions: readonly string[],
  table: ColumnTable,
): boolean =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  holdsAny(permissions, columnTablePolicies[table].readWith);

// A table a Record column links to: its name, the kind of record its links open, and whether a role
// sees its records, so sees links to them.
interface LinkedTablePolicy {
  name: string;
  kind: RecordKeyKind;
  sees: (access: ClassAccess) => boolean;
}

// A linked table that has columns of its own, seen as it is.
const ofColumnTable = (
  table: ColumnTable,
  kind: RecordKeyKind,
): LinkedTablePolicy => ({
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  name: columnTablePolicies[table].name,
  kind,
  sees: ({ permissions }) => seesColumnTable(permissions, table),
});

export const linkedTablePolicies: Readonly<
  Record<LinkedTable, LinkedTablePolicy>
> = {
  people: ofColumnTable("people", "person"),
  features: ofColumnTable("features", "feature"),
  projects: ofColumnTable("projects", "project"),
  proposals: ofColumnTable("proposals", "proposal"),
  customers: ofColumnTable("customers", "customer"),
  milestones: ofColumnTable("milestones", "milestone"),
  releases: ofColumnTable("releases", "release"),
  schedules: ofColumnTable("schedules", "schedule"),
  feature_teams: {
    name: "Feature teams",
    kind: "team",
    sees: ({ permissions }) => permissions.includes("feature-teams:view"),
  },
  activities: ofColumnTable("activities", "activity"),
  // Planned hires are shown on People, and are the hiring plan.
  planned_hires: {
    name: "Planned hires",
    kind: "hire",
    sees: (access) =>
      access.permissions.includes("people:view") && seesHiringPlan(access),
  },
};

// Whether a role sees a column's links: none, or to a table the role sees.
export const seesLinkedTable = (
  access: ClassAccess,
  linkedTable: LinkedTable | null,
): boolean =>
  // The table is always one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  linkedTable === null || linkedTablePolicies[linkedTable].sees(access);

// Whether permissions let a role see an added column's table and class.
const seesColumnClassOf = (
  permissions: readonly Permission[],
  column: { table: ColumnTable; dataClass: Tier },
): boolean =>
  seesColumnTable(permissions, column.table) &&
  seesClass(permissions, column.dataClass);

// Whether a role sees an added column and its values: its own table, its class, and the table it
// links to, if any, so a column linking to another table is seen only by those who see both.
export const seesColumnOf = (
  access: ClassAccess,
  column: {
    table: ColumnTable;
    dataClass: Tier;
    linkedTable: LinkedTable | null;
  },
): boolean =>
  seesColumnClassOf(access.permissions, column) &&
  seesLinkedTable(access, column.linkedTable);

// Whether permissions let a role add, change and remove a table's columns: those that edit the table,
// which need not grant seeing it.
export const editsColumnsOf = (
  permissions: readonly string[],
  table: ColumnTable,
): boolean =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  holdsAny(permissions, columnTablePolicies[table].editWith) &&
  seesColumnTable(permissions, table) &&
  permissions.includes(columnSight);

// A Files column a file is uploaded to: on a table, or on a private page, by its maker.
export type UploadColumn =
  | { table: ColumnTable; dataClass: Tier }
  | { pageMaker: string; dataClass: Tier };

// Whether a user may upload a file to a column. On a table: they see the column, may edit the
// table, and, beyond General, edit the column's class. On a private page, as typing in it needs:
// they made the page, their role may make pages, and they see the column's class.
export const mayUploadTo = (
  uploader: { id: string; permissions: readonly Permission[] },
  column: UploadColumn,
): boolean => {
  const { permissions } = uploader;
  if ("pageMaker" in column) {
    return (
      mayEditPrivatePage(uploader, { userId: column.pageMaker }) &&
      seesClass(permissions, column.dataClass)
    );
  }
  return (
    seesColumnClassOf(permissions, column) &&
    holdsAny(permissions, columnTablePolicies[column.table].editWith) &&
    editsClass(permissions, column.dataClass)
  );
};

// Room for every column a table's work needs, while no table's columns can grow without end.
export const mostAddedColumns = 100;

// The refusal of a table's added columns past their cap, naming the table, so an approver deciding
// drafts on several tables knows which.
export const tooManyAddedColumns = (table: ColumnTable): string =>
  // The table is always one of those that take added columns.
  // eslint-disable-next-line security/detect-object-injection
  `The ${columnTablePolicies[table].name} table holds at most ${capped(mostAddedColumns)} added columns.`;

// The refusal of adding columns to a table that holds as many as given, or none while they fit.
export const addedColumnsRefusal = (
  table: ColumnTable,
  held: number,
  adding = 1,
): string | undefined =>
  passesCap(mostAddedColumns, held, adding)
    ? tooManyAddedColumns(table)
    : undefined;
