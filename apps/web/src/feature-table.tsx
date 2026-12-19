// SPDX-License-Identifier: Apache-2.0

// Features' table: its columns and the groups its rows can be put in.

import { planLinkable } from "./linkable-records.ts";
import {
  type Choice,
  cycleOrderProblem,
  cycleSpan,
  type Feature,
  featureCycleMonths,
  featureKeptBy,
  featureReleaseColumnKey,
  notOfFeatureStream,
  planColumnNames,
  type Project,
  type Proposal,
  shownColumnNames,
} from "@fathom/shared";
import { type AddedColumns } from "./added-columns.ts";
import { choice } from "./lists.ts";
import {
  cycleChoiceId,
  type ReleaseGroup,
  type TableChoices,
  targetOf,
  teamSourcesOf,
} from "./projects.ts";
import { cycleSpots, releaseSpots } from "./cycle-spots.ts";
import { type FeatureFields } from "./plan-record-operations.ts";
import { byChoice, holdsChoices } from "./choice-grouping.ts";
import {
  choicesAs,
  customersColumn,
  field,
  inGroupsThenAdded,
  namersColumn,
  newKind,
  type PlanChange,
  planTable,
  workRemoveTurnedOff,
  savedKind,
  valuedRequest,
  wordsOf,
} from "./plan-table.tsx";
import {
  type Column,
  type ColumnGroup,
  type RecordTable,
  type RowGrouping,
  type RowProblem,
} from "./record-table.ts";
import { derivedColumn } from "./grid-drafts.ts";
import type { CellValue } from "./table-view.ts";
import { type RowGroup, rankOfNone } from "./row-groups.ts";
import {
  byNeededBy,
  planningColumns,
  staffedColumnKey,
  colourFormColumn,
  teamSizeColumn,
  teamSizeColumnKey,
} from "./planning-columns.tsx";

// A column of the projects or proposals that name a feature. It is set on a feature once it is added.
function featureNamersColumn(
  key: "projectIds" | "proposalIds",
  label: string,
  records: readonly (Project | Proposal)[],
  drafted: readonly (Project | Proposal)[],
  editable: boolean,
): Column<Feature, PlanChange> {
  return {
    ...namersColumn<Feature>(key, label, records, drafted, "featureIds"),
    readOnlyOn: (kind) => !editable || kind === newKind,
  };
}

// The cycle a feature's stream and first day name, as a choice, or none.
const cycleIn = (
  streamId: string | null | undefined,
  cycle: string | null | undefined,
): string[] =>
  typeof streamId === "string" && typeof cycle === "string"
    ? [cycleChoiceId(streamId, cycle)]
    : [];

const targetChoiceOf = (target: Partial<Feature>): string[] =>
  cycleIn(target.targetStreamId, target.targetCycle);

const startOf = (feature: Partial<Feature>): string[] =>
  cycleIn(feature.startStreamId, feature.startCycle);

// The cycle a feature starts in: by default its target cycle, which an empty one is filled in with. It
// is chosen from the target's schedule up to the target, or from any while the target is empty.
function startColumn({
  cycles,
  streams,
}: Pick<TableChoices, "cycles" | "streams">): Column<Feature, PlanChange> {
  return derivedColumn<Feature, Column<Feature, PlanChange>>(
    {
      ...field<Feature>("startCycle", planColumnNames.startCycle, "choice", {
        choices: [...cycles],
      }),
      value: startOf,
      spots: (feature) => cycleSpots(startOf(feature), streams),
      live: (draft) => startOf(draft.live),
      change: (value) => {
        const { targetStreamId, targetCycle } = targetOf(
          (value as string[]).at(0),
        );
        return { startStreamId: targetStreamId, startCycle: targetCycle };
      },
      filledIn: targetChoiceOf,
      standInFrom: { label: planColumnNames.targetCycle },
      pickableOn: (choice, feature, _kind, values) => {
        // A saved feature's target, or a new one's chosen so far.
        const target =
          feature === undefined
            ? targetOf((values?.targetCycle as string[] | undefined)?.at(0))
            : feature;
        if (target.targetStreamId == null || target.targetCycle == null) {
          return true;
        }
        const offered = targetOf(choice.id);
        return (
          offered.targetStreamId === target.targetStreamId &&
          offered.targetCycle !== null &&
          offered.targetCycle <= target.targetCycle
        );
      },
    },
    ["startStreamId"],
  );
}

// The span a feature's team size is worked out over, from its start cycle's first month, or its
// target's, to its target cycle's last; none without a target.
const featureSpan =
  (streams: TableChoices["streams"]) => (feature: Feature) => {
    const months = featureCycleMonths(feature, streams);
    return months === undefined || feature.targetCycle === null
      ? undefined
      : cycleSpan(months.first, months.last);
  };

// Why a feature's start and target cycles, taken together, can't be so: on different schedules, or a
// start after the target, named under the column changed, or under Start cycle for a new feature.
export function featureRecordProblem(
  values: Record<string, CellValue>,
  _others: () => Record<string, CellValue>[],
  changed?: string,
): RowProblem | undefined {
  const cycleIn = (value: CellValue | undefined) =>
    targetOf((value as string[] | undefined)?.at(0));
  const start = cycleIn(values.startCycle);
  const target = cycleIn(values.targetCycle);
  const column = changed === "targetCycle" ? "targetCycle" : "startCycle";
  const message =
    start.targetStreamId !== null &&
    target.targetStreamId !== null &&
    start.targetStreamId !== target.targetStreamId
      ? notOfFeatureStream
      : cycleOrderProblem(
          { start: start.targetCycle, target: target.targetCycle },
          column === "targetCycle" ? "target" : "start",
        );
  return message === undefined ? undefined : { message, column };
}

// A target cycle is stored as its stream and the cycle's first day.
const targetReads = ["targetStreamId", "targetCycle"];

// The release a feature's target cycle is in, or that cycle's stream when it is in none, worked out
// rather than entered, and empty in Later.
function releaseColumn({
  releaseOfCycle,
  live,
  releaseChanges,
}: Pick<TableChoices, "releaseOfCycle" | "live" | "releaseChanges">): Column<
  Feature,
  PlanChange
> {
  const liveReleaseOfCycle = live?.releaseOfCycle ?? releaseOfCycle;
  const groups = new Map(
    [...liveReleaseOfCycle.values(), ...releaseOfCycle.values()].map(
      (group) => [group.key, group],
    ),
  );
  const releaseIn =
    (of: ReadonlyMap<string, ReleaseGroup>) => (target: Partial<Feature>) =>
      targetChoiceOf(target).flatMap((cycle) => {
        const group = of.get(cycle);
        return group === undefined ? [] : [group.key];
      });
  return derivedColumn<Feature, Column<Feature, PlanChange>>(
    {
      ...field<Feature>(
        featureReleaseColumnKey,
        shownColumnNames.release,
        "choice",
        {
          readOnly: true,
          emptyLabel: "Later",
          choices: [...groups.values()]
            .sort((a, b) => a.rank - b.rank)
            .map(({ key, name }) => choice(key, name, false)),
        },
      ),
      choiceColour: (key) => groups.get(key)?.colour ?? null,
      value: releaseIn(releaseOfCycle),
      spots: (feature) =>
        targetChoiceOf(feature).flatMap((cycle) =>
          releaseSpots(releaseOfCycle.get(cycle)),
        ),
      live: (draft) => releaseIn(liveReleaseOfCycle)(draft.live),
      changedElsewhere: (feature) =>
        targetChoiceOf(feature)
          .map((cycle) => releaseChanges?.get(cycle))
          .find((change) => change !== undefined),
      change: () => ({}),
    },
    targetReads,
  );
}

// A feature's built-in columns in the headed groups its details show them in, in order: the order
// the table starts its columns in too, so the two read alike.
export const featureColumnGroups: readonly ColumnGroup[] = [
  { title: "Details", keys: ["name", "statusId", "description", "note"] },
  {
    title: "Customers and commitments",
    keys: ["customerIds", "projectIds", "proposalIds"],
  },
  {
    title: "Planning",
    keys: [
      "priorityId",
      "neededBy",
      "estimateHours",
      "sizeId",
      "riskId",
      featureReleaseColumnKey,
      "startCycle",
      "targetCycle",
      "featureTeamId",
      teamSizeColumnKey,
      staffedColumnKey,
    ],
  },
];

// The fields of a feature that another kind's editors decide, and whether they can be changed here.
export interface FeatureEdits {
  // A feature's customers, and the projects and proposals that name it: by those who edit the plan.
  editsCommitments?: boolean;
  // A feature's feature team: by those who edit feature teams.
  editsFeatureTeams?: boolean;
  // A new feature's colour: by those who choose features' colours.
  coloursFeatures?: boolean;
}

export function featureColumns(
  choices: TableChoices,
  {
    shown: { fields, lists, order } = choices.featureColumns,
    editsCommitments = false,
    editsFeatureTeams = false,
  }: { shown?: AddedColumns } & FeatureEdits = {},
): Column<Feature, PlanChange>[] {
  const builtIn: Column<Feature, PlanChange>[] = [
    ...planningColumns<Feature>(choices, { editsFeatureTeams }),
    {
      ...customersColumn<Feature>(choices.customers, choices.drafted.features),
      readOnlyOn: () => !editsCommitments,
    },
    featureNamersColumn(
      "projectIds",
      planColumnNames.projectIds,
      choices.projects,
      choices.drafted.projects,
      editsCommitments,
    ),
    featureNamersColumn(
      "proposalIds",
      planColumnNames.proposalIds,
      choices.proposals,
      choices.drafted.proposals,
      editsCommitments,
    ),
    derivedColumn<Feature, Column<Feature, PlanChange>>(
      {
        ...field<Feature>(
          "targetCycle",
          planColumnNames.targetCycle,
          "choice",
          {
            choices: choices.cycles,
            emptyLabel: "Later",
          },
        ),
        value: targetChoiceOf,
        spots: (feature) =>
          cycleSpots(targetChoiceOf(feature), choices.streams),
        live: (draft) => targetChoiceOf(draft.live),
        change: (value) => targetOf((value as string[]).at(0)),
      },
      ["targetStreamId"],
    ),
    startColumn(choices),
    releaseColumn(choices),
    ...(choices.teamSize === undefined
      ? []
      : [
          teamSizeColumn<Feature>(
            choices.teamSize,
            featureSpan(choices.streams),
            ["estimateHours", "startStreamId", "startCycle", ...targetReads],
          ),
        ]),
  ];
  return inGroupsThenAdded(builtIn, featureColumnGroups, {
    fields,
    lists,
    order,
    linkable: planLinkable(choices),
    conversions: choices.effortConversions,
    lookups: choices.lookups,
    team: teamSourcesOf(choices),
  });
}

// After every group, for the features that target no cycle, or one no longer offered.
const later: RowGroup = {
  key: "later",
  label: "Later",
  rank: rankOfNone,
};

// The rows' groups by the cycle each feature targets, then Later.
const byTarget = (
  key: string,
  label: string,
  groupOfCycle: ReadonlyMap<string, RowGroup>,
): RowGrouping<Feature> => ({
  key,
  label,
  holds: "time",
  of: (feature) => {
    const [cycle = ""] = targetChoiceOf(feature);
    return [groupOfCycle.get(cycle) ?? later];
  },
});

// Each cycle in the choices' order.
const byCycle = (cycles: readonly Choice[]) =>
  byTarget(
    "targetCycle",
    "Cycle",
    new Map(
      cycles.map(({ id, label }, rank) => [id, { key: id, label, rank }]),
    ),
  );

// The columns whose choices the rows can be grouped by, a feature under each it holds, apart from
// the target cycle and its release, grouped by their own.
// The grouped columns whose choices are listed by name, as the server sends them.
const groupedByName = new Set([
  "featureTeamId",
  "customerIds",
  "projectIds",
  "proposalIds",
]);

const groupedByChoice = (column: Column<Feature, PlanChange>) =>
  holdsChoices(column) &&
  column.key !== "targetCycle" &&
  column.key !== "startCycle" &&
  column.key !== featureReleaseColumnKey;

// Features' table, or, for the board, whose columns are cycles, its rows grouped by anything else.
export function featureTable(
  choices: TableChoices,
  {
    onOpen,
    board = false,
    ...edits
  }: {
    onOpen?: (feature: Feature) => void;
    // Whether the rows are a board's, whose columns are cycles.
    board?: boolean;
  } & FeatureEdits = {},
): RecordTable<Feature, PlanChange, FeatureFields> {
  const byListed = featureColumns(choices, edits)
    .filter(groupedByChoice)
    .map((column) =>
      byChoice(column, groupedByName.has(column.key) ? { holds: "names" } : {}),
    );
  const table = planTable<Feature, FeatureFields>({
    type: "feature",
    renamings: choices.renamings,
    ...wordsOf("features"),
    kinds: [newKind, savedKind],
    columns: (shown, asLive) =>
      featureColumns(choicesAs(choices, asLive), { shown, ...edits }),
    groupings: [
      ...(board ? [] : [byCycle(choices.cycles)]),
      byTarget("release", shownColumnNames.release, choices.releaseOfCycle),
      byNeededBy,
      ...byListed,
    ],
    request: (changes) => valuedRequest(changes) as FeatureFields,
    recordProblem: featureRecordProblem,
    showDetails: onOpen,
    removeTurnedOff: (feature) =>
      workRemoveTurnedOff(
        feature,
        "feature",
        featureKeptBy(choices, feature.id),
      ),
  });
  return edits.coloursFeatures === true
    ? { ...table, formColumns: [colourFormColumn<Feature>(choices)] }
    : table;
}
