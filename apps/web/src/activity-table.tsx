// SPDX-License-Identifier: Apache-2.0

// Activities' table: its columns, in the order its details show them, and the groups its rows can
// be put in.

import { planLinkable } from "./linkable-records.ts";
import {
  type Activity,
  activitySpanEnd,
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
  workRemoveTurnedOff,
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
import { releaseSpots } from "./cycle-spots.ts";
import {
  releaseGroups,
  scheduledReleases,
  type TableChoices,
  teamSourcesOf,
} from "./projects.ts";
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

// Where an activity's team size ends, by the rule Allocations shares: a project's last milestone,
// as the view shows the project's dates, and a release's last cycle, as its schedule shows it.
const spanEnd = (
  activity: Activity,
  { projects, streams }: EndChoices,
): Pick<TeamSizeSpan, "end" | "endsWith"> | undefined => {
  const ending = activitySpanEnd(activity, {
    projectLastDay: (projectId) =>
      projects.find(({ id }) => id === projectId)?.dates.last,
    releaseLastCycle: (releaseId) => {
      const scheduled = scheduledReleases(streams).find(
        ({ release }) => release.id === releaseId,
      );
      return (
        scheduled &&
        cycleOf(scheduled.stream.id, scheduled.release.lastCycle, streams)
      );
    },
  });
  return ending && { end: ending.end, endsWith: spanEndWords(ending.name) };
};

// The span an activity's team size is worked out over: from its start month to its end, as
// Allocations reads it; none without either.
const activitySpan =
  (choices: EndChoices) =>
  (activity: Activity): TeamSizeSpan | undefined => {
    if (activity.startMonth === null) return undefined;
    const ends = spanEnd(activity, choices);
    return ends === undefined
      ? undefined
      : { start: { month: activity.startMonth }, ...ends };
  };

const releaseColumn = ({
  releases,
  streams,
}: Pick<TableChoices, "releases" | "streams">): Column<
  Activity,
  PlanChange
> => {
  const { ofRelease } = releaseGroups(streams);
  return {
    ...field<Activity>("releaseId", planColumnNames.releaseId, "choice", {
      choices: releases,
      emptyLabel: noOwner,
    }),
    spots: ({ releaseId }) =>
      releaseId === null ? [] : releaseSpots(ofRelease.get(releaseId)),
  };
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
    releaseColumn(choices),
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
    team: teamSourcesOf(choices),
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
      removeTurnedOff: (activity) => workRemoveTurnedOff(activity, "activity"),
    }),
    // Only those who change activities add them, and they choose an activity's colour too.
    formColumns: [colourFormColumn<Activity>(choices)],
    recordProblem: (values, _others, changed) =>
      activityProblem(values, changed),
  };
}
