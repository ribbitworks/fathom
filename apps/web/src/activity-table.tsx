// SPDX-License-Identifier: Apache-2.0

// Activities' table: its columns, in the order its details show them, and the groups its rows can
// be put in.

import { planLinkable } from "./linkable-records.ts";
import {
  type Activity,
  activityEnd,
  type ActivityEnd,
  activityOwnerProblem,
  cycleOf,
  ownersAfter,
  planColumnNames,
} from "@fathom/shared";
import { type AddedColumns } from "./added-columns.ts";
import type { CellValue } from "./table-view.ts";
import { byChoice, holdsChoices } from "./choice-grouping.ts";
import {
  choicesAs,
  field,
  projectColumn,
  inGroupsThenAdded,
  newKind,
  type PlanChange,
  planTable,
  valuedRequest,
  wordsOf,
  savedKind,
} from "./plan-table.tsx";
import {
  byNeededBy,
  planningColumns,
  spanEndWords,
  staffedColumnKey,
  colourFormColumn,
  teamSizeColumn,
  teamSizeColumnKey,
  type TeamSizeSpan,
} from "./planning-columns.tsx";
import { scheduledReleases, type TableChoices } from "./projects.ts";
import type { ActivityFields } from "./plan-record-operations.ts";
import type {
  Column,
  ColumnGroup,
  RecordTable,
  RowProblem,
} from "./record-table.ts";

// An activity's built-in columns in the headed groups its details show them in, in order: the
// order the table starts its columns in too.
export const activityColumnGroups: readonly ColumnGroup[] = [
  {
    title: "Details",
    keys: ["name", "statusId", "description", "note", "releaseId", "projectId"],
  },
  {
    title: "Planning",
    keys: [
      "priorityId",
      "startMonth",
      "neededBy",
      "estimateHours",
      "sizeId",
      "riskId",
      "featureTeamId",
      teamSizeColumnKey,
      staffedColumnKey,
    ],
  },
];

// What the Release or Project an activity doesn't belong to reads, alike in its cells, details and
// drafts.
const noOwner = "None";

type EndChoices = Pick<TableChoices, "projects" | "streams">;

// Where an activity's team size ends, and what that end is: a project's last milestone, as the view
// shows the project's dates, ends on its day, and a release's last cycle with its last month; none
// where the project has no milestone.
function spanEnd(
  end: ActivityEnd,
  { projects, streams }: EndChoices,
): Pick<TeamSizeSpan, "end" | "endsWith"> | undefined {
  switch (end.from) {
    case "neededBy":
      return {
        end: { month: end.month },
        endsWith: spanEndWords({ field: "neededBy" }),
      };
    case "project": {
      const last = projects.find(({ id }) => id === end.projectId)?.dates.last;
      return last === undefined || last === null
        ? undefined
        : { end: { day: last }, endsWith: spanEndWords({ field: "project" }) };
    }
    case "release": {
      const scheduled = scheduledReleases(streams).find(
        ({ release }) => release.id === end.releaseId,
      );
      const cycle =
        scheduled === undefined
          ? undefined
          : cycleOf(scheduled.stream.id, scheduled.release.lastCycle, streams);
      const month = cycle?.months.at(-1)?.month;
      return cycle === undefined || month === undefined
        ? undefined
        : {
            end: { month },
            endsWith: spanEndWords({ field: "release", cycle: cycle.name }),
          };
    }
  }
}

// The span an activity's team size is worked out over: from its start month to its end, as
// Allocations reads it; none without either.
const activitySpan =
  (choices: EndChoices) =>
  (activity: Activity): TeamSizeSpan | undefined => {
    const end = activityEnd(activity);
    if (activity.startMonth === null || end === undefined) return undefined;
    const ends = spanEnd(end, choices);
    return ends === undefined
      ? undefined
      : { start: { month: activity.startMonth }, ...ends };
  };

export function activityColumns(
  choices: TableChoices,
  {
    shown: { fields, lists, order } = choices.activityColumns,
    editsFeatureTeams = false,
  }: {
    shown?: AddedColumns;
    // An activity's feature team is set only by those who edit feature teams, as a feature's is.
    editsFeatureTeams?: boolean;
  } = {},
): Column<Activity, PlanChange>[] {
  const builtIn: Column<Activity, PlanChange>[] = [
    ...planningColumns<Activity>(choices, { editsFeatureTeams }),
    field<Activity>("releaseId", planColumnNames.releaseId, "choice", {
      choices: choices.releases,
      emptyLabel: noOwner,
    }),
    projectColumn<Activity>(choices.projects, { emptyLabel: noOwner }),
    field<Activity>("startMonth", planColumnNames.startMonth, "month"),
    ...(choices.teamSize === undefined
      ? []
      : [
          teamSizeColumn<Activity>(choices.teamSize, activitySpan(choices), [
            "estimateHours",
            "startMonth",
            "neededBy",
            "projectId",
            "releaseId",
          ]),
        ]),
  ];
  return inGroupsThenAdded(builtIn, activityColumnGroups, {
    fields,
    lists,
    order,
    linkable: planLinkable(choices),
    conversions: choices.effortConversions,
    lookups: choices.lookups,
  });
}

const ownerIn = (
  values: Record<string, CellValue>,
  key: "releaseId" | "projectId",
) => {
  // The key is always one of the two fields naming an owner.
  // eslint-disable-next-line security/detect-object-injection
  const [owner = null] = (values[key] as string[] | undefined) ?? [];
  return owner;
};

// Why an activity's values can't be saved: it belongs to neither a release nor a project, or, in a
// new one, to both. Checked when one of those two changes, by the rule that moves it, or when the
// whole record is added.
export function activityProblem(
  values: Record<string, CellValue>,
  changed?: string,
): RowProblem | undefined {
  const owners = {
    releaseId: ownerIn(values, "releaseId"),
    projectId: ownerIn(values, "projectId"),
  };
  if (changed === undefined) {
    const message = activityOwnerProblem(owners);
    return message === undefined ? undefined : { message, column: "releaseId" };
  }
  if (changed !== "releaseId" && changed !== "projectId") return undefined;
  const message = activityOwnerProblem(
    // The key is always one of the two fields naming an owner.
    // eslint-disable-next-line security/detect-object-injection
    ownersAfter(owners, { [changed]: owners[changed] }),
  );
  return message === undefined ? undefined : { message, column: changed };
}

// The grouped columns whose choices are listed by name, as the server sends them.
const groupedByName = new Set(["featureTeamId", "releaseId", "projectId"]);

export function activityTable(
  choices: TableChoices,
  {
    onOpen,
    editsFeatureTeams = false,
  }: {
    onOpen?: (activity: Activity) => void;
    editsFeatureTeams?: boolean;
  } = {},
): RecordTable<Activity, PlanChange, ActivityFields> {
  const byListed = activityColumns(choices)
    .filter(holdsChoices)
    .map((column) =>
      byChoice(column, groupedByName.has(column.key) ? { holds: "names" } : {}),
    );
  return {
    ...planTable<Activity, ActivityFields>({
      type: "activity",
      renamings: choices.renamings,
      ...wordsOf("activities"),
      kinds: [newKind, savedKind],
      columns: (shown, asLive) =>
        activityColumns(choicesAs(choices, asLive), {
          shown,
          editsFeatureTeams,
        }),
      groupings: [byNeededBy, ...byListed],
      request: (changes) => valuedRequest(changes) as ActivityFields,
      showDetails: onOpen,
    }),
    // Only those who change activities add them, and they choose an activity's colour too.
    formColumns: [colourFormColumn<Activity>(choices)],
    recordProblem: (values, _others, changed) =>
      activityProblem(values, changed),
  };
}
