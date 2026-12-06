// SPDX-License-Identifier: Apache-2.0

// The headings of each table's built-in columns, which an added column can't take, so no table
// shows two columns by one name.

import { activityColumnKeys } from "./activities.ts";
import { builtInColumnNames } from "./changes.ts";
import type { ColumnTable } from "./column-tables.ts";
import { featureColumnKeys } from "./features.ts";
import { sameName } from "./lists.ts";
import {
  customerColumnKeys,
  milestoneColumnKeys,
  planColumnNames,
  planIdNames,
  projectColumnKeys,
  proposalColumnKeys,
} from "./projects.ts";
import { releaseColumnKeys, scheduleColumnKeys } from "./releases.ts";

// The column every table can show, of its records' keys.
export const keyColumnName = "Key";

// The hidden heading of every table's column of row menus, which screen readers read.
export const actionsColumnName = "Actions";

// The columns every table, a private page's among them, has.
const everyTable = [keyColumnName, actionsColumnName];

// The plan's columns worked out from other records, not kept on the record itself.
export const shownColumnNames = {
  release: "Release",
  staffed: "Staffed",
  activityIds: "Activities",
  first: "First milestone",
  last: "Last milestone",
  nextDelivery: "Next delivery",
} as const;

export const releaseColumnNames: Record<
  (typeof releaseColumnKeys)[number],
  string
> = {
  name: shownColumnNames.release,
  schedule: "Schedule",
  shipsOn: "Ships on",
  cycles: "Cycles",
  features: planColumnNames.featureIds,
  activityIds: shownColumnNames.activityIds,
  status: "Status",
};

export const scheduleColumnNames: Record<
  (typeof scheduleColumnKeys)[number],
  string
> = {
  name: releaseColumnNames.schedule,
  currentCycle: "Current cycle",
  cycleStarts: "Cycle starts",
  cycleEnds: "Cycle ends",
  features: "Features this cycle",
  nextRelease: "Next release",
  releaseDate: releaseColumnNames.shipsOn,
  lengthNow: "Cycle length",
  endsOn: "Schedule ends",
};

type PlanKey = keyof typeof planColumnNames;

const planned = (keys: readonly PlanKey[]) =>
  // eslint-disable-next-line security/detect-object-injection -- the keys are the plan's own
  keys.map((key) => planColumnNames[key]);

// A project's or proposal's own ID is named for its kind.
const withId = (
  keys: readonly (PlanKey | "externalId")[],
  id: string,
): string[] =>
  // eslint-disable-next-line security/detect-object-injection -- the keys are the plan's own
  keys.map((key) => (key === "externalId" ? id : planColumnNames[key]));

export const builtInHeadings: Record<ColumnTable, readonly string[]> = {
  people: [...builtInColumnNames.values(), ...everyTable],
  features: [
    ...planned(featureColumnKeys),
    ...planned(["projectIds", "proposalIds"]),
    shownColumnNames.release,
    shownColumnNames.staffed,
    ...everyTable,
  ],
  activities: [
    ...planned(activityColumnKeys),
    shownColumnNames.staffed,
    ...everyTable,
  ],
  proposals: [
    ...withId(proposalColumnKeys, planIdNames.proposal),
    ...everyTable,
  ],
  projects: [
    ...withId(projectColumnKeys, planIdNames.project),
    shownColumnNames.activityIds,
    shownColumnNames.first,
    shownColumnNames.last,
    shownColumnNames.nextDelivery,
    ...everyTable,
  ],
  customers: [
    ...planned(customerColumnKeys),
    ...planned(["projectIds", "proposalIds", "featureIds"]),
    ...everyTable,
  ],
  milestones: [...planned(milestoneColumnKeys), ...everyTable],
  releases: [...Object.values(releaseColumnNames), ...everyTable],
  schedules: [...Object.values(scheduleColumnNames), ...everyTable],
};

// The built-in column on the table, or on a private page, whose only ones are Key and Actions, named
// so, case and spaces at either end ignored.
const builtInHeadingOf = (table: ColumnTable | "private", name: string) =>
  // eslint-disable-next-line security/detect-object-injection -- the table is one of columnTables
  (table === "private" ? everyTable : builtInHeadings[table]).find((heading) =>
    sameName(heading, name),
  );

export const builtInHeadingTaken = (
  table: ColumnTable | "private",
  name: string,
): boolean => builtInHeadingOf(table, name) !== undefined;

// Why a column on a private page can't be named so, if it can't.
export function privateHeadingProblem(name: string): string | undefined {
  const heading = builtInHeadingOf("private", name);
  return heading === undefined
    ? undefined
    : `No column can be called ${heading}`;
}
