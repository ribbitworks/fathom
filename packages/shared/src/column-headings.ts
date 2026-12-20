// SPDX-License-Identifier: Apache-2.0

// The headings of each table's built-in columns, which an added column can't take, so no table
// shows two columns by one name.

import { activityColumnKeys } from "./activities.ts";
import { builtInDays, planSpanColumns } from "./calculations.ts";
import { builtInColumnNames } from "./changes.ts";
import type { ColumnTable } from "./column-tables.ts";
import { featureColumnKeys } from "./features.ts";
import { planColumnNames } from "./plan-column-names.ts";
import type { LinkedTable } from "./people.ts";
import { sameName } from "./lists.ts";
import {
  customerColumnKeys,
  milestoneColumnKeys,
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
  teamSize: "Team size",
  staffed: "Staffed",
  activityIds: "Activities",
  first: "First milestone",
  last: "Last milestone",
  nextDelivery: "Next delivery",
} as const;

export const featureReleaseColumnKey =
  "release" satisfies keyof typeof shownColumnNames;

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

// The plan's columns of the keys, by key, a project's or proposal's own ID named for its kind.
const planned = (
  keys: readonly (PlanKey | "externalId")[],
  id = "",
): ReadonlyMap<string, string> =>
  new Map(
    keys.map((key) => [
      key,
      // eslint-disable-next-line security/detect-object-injection -- the keys are the plan's own
      key === "externalId" ? id : planColumnNames[key],
    ]),
  );

// Each table's built-in columns kept on its records, by key, with their headings, in the order the
// table shows them.
export const builtInColumnsOf: Record<
  ColumnTable,
  ReadonlyMap<string, string>
> = {
  people: builtInColumnNames,
  features: planned(
    featureColumnKeys.flatMap((key) =>
      key === "customerIds" ? [key, "projectIds", "proposalIds"] : [key],
    ),
  ),
  activities: planned(activityColumnKeys),
  proposals: planned(proposalColumnKeys, planIdNames.proposal),
  projects: planned(projectColumnKeys, planIdNames.project),
  customers: planned([
    ...customerColumnKeys,
    "projectIds",
    "proposalIds",
    "featureIds",
  ]),
  milestones: planned(milestoneColumnKeys),
  releases: new Map(Object.entries(releaseColumnNames)),
  schedules: new Map(Object.entries(scheduleColumnNames)),
};

// A table's built-in columns among a plan's own cycles and months.
const planSpansOf = (table: ColumnTable): readonly string[] =>
  planSpanColumns.filter((key) =>
    // eslint-disable-next-line security/detect-object-injection -- one of the fixed tables
    builtInColumnsOf[table].has(key),
  );

// The built-in days, months and cycles of each table, a team size or end date may start or end on
// on its own table or through a lookup.
const spanColumns: Readonly<Record<LinkedTable, readonly string[]>> = {
  people: builtInDays,
  planned_hires: builtInDays,
  features: planSpansOf("features"),
  activities: planSpansOf("activities"),
  proposals: planSpansOf("proposals"),
  projects: planSpansOf("projects"),
  customers: [],
  milestones: ["date"],
  releases: ["shipsOn"],
  schedules: ["cycleStarts", "cycleEnds", "releaseDate", "endsOn"],
  feature_teams: [],
};

export const spanColumnsOf = (table: LinkedTable): readonly string[] =>
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed tables
  spanColumns[table];

// Whether a table has a plan's own Effort, which a team size or end date may work from.
export const hasPlannedEffort = (table: ColumnTable): boolean =>
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed tables
  builtInColumnsOf[table].has("estimateHours");

// The headings of a table's built-in columns, then those worked out from other records.
const headingsOf = (table: ColumnTable, ...shown: string[]) => [
  // eslint-disable-next-line security/detect-object-injection -- the table is one of columnTables
  ...builtInColumnsOf[table].values(),
  ...shown,
  ...everyTable,
];

export const builtInHeadings: Record<ColumnTable, readonly string[]> = {
  people: headingsOf("people"),
  features: headingsOf(
    "features",
    shownColumnNames.release,
    shownColumnNames.teamSize,
    shownColumnNames.staffed,
  ),
  activities: headingsOf(
    "activities",
    shownColumnNames.teamSize,
    shownColumnNames.staffed,
  ),
  proposals: headingsOf("proposals"),
  projects: headingsOf(
    "projects",
    shownColumnNames.activityIds,
    shownColumnNames.first,
    shownColumnNames.last,
    shownColumnNames.nextDelivery,
  ),
  customers: headingsOf("customers"),
  milestones: headingsOf("milestones"),
  releases: headingsOf("releases"),
  schedules: headingsOf("schedules"),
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
    : `No column can be called ${heading}.`;
}
