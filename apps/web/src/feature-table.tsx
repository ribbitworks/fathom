// SPDX-License-Identifier: Apache-2.0

// Features' table: its columns and the groups its rows can be put in.

import { planLinkable } from "./linkable-records.ts";
import {
  type Choice,
  cycleMonthsOf,
  cycleOrderProblem,
  cycleSpan,
  type Feature,
  featureCycles,
  featureKeptBy,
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
} from "./projects.ts";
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
  removeTurnedOffBy,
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

const cycleOf = (target: Partial<Feature>): string[] =>
  cycleIn(target.targetStreamId, target.targetCycle);

const startOf = (feature: Partial<Feature>): string[] =>
  cycleIn(feature.startStreamId, feature.startCycle);

// The cycle a feature starts in: by default its target cycle, which an empty one stands in with. It
// is chosen from the target's schedule up to the target, or from any while the target is empty.
function startColumn(cycles: readonly Choice[]): Column<Feature, PlanChange> {
  const labelOf = new Map(cycles.map(({ id, label }) => [id, label]));
  return {
    ...field<Feature>("startCycle", planColumnNames.startCycle, "choice", {
      choices: [...cycles],
    }),
    value: startOf,
    live: (draft) => startOf(draft.live),
    change: (value) => {
      const { targetStreamId, targetCycle } = targetOf(
        (value as string[]).at(0),
      );
      return { startStreamId: targetStreamId, startCycle: targetCycle };
    },
    standIn: (feature) => {
      const [target] = cycleOf(feature);
      return target === undefined ? "" : (labelOf.get(target) ?? "");
    },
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
  };
}

// The span a feature's team size is worked out over, from its start cycle's first month, or its
// target's, to its target cycle's last; none without a target.
const featureSpan =
  (streams: TableChoices["streams"] = []) =>
  (feature: Partial<Feature>) => {
    if (feature.targetCycle == null) return undefined;
    const cycles = featureCycles({
      startStreamId: feature.startStreamId ?? null,
      startCycle: feature.startCycle ?? null,
      targetStreamId: feature.targetStreamId ?? null,
      targetCycle: feature.targetCycle,
    });
    if (cycles === undefined) return undefined;
    const first = cycleMonthsOf(cycles.streamId, cycles.firstCycle, streams);
    const last = cycleMonthsOf(cycles.streamId, cycles.lastCycle, streams);
    return first === undefined || last === undefined
      ? undefined
      : cycleSpan(first, last);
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

export const releaseColumnKey = "release";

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
      cycleOf(target).flatMap((cycle) => {
        const group = of.get(cycle);
        return group === undefined ? [] : [group.key];
      });
  return {
    ...field<Feature>(releaseColumnKey, shownColumnNames.release, "choice", {
      readOnly: true,
      emptyLabel: "Later",
      choices: [...groups.values()]
        .sort((a, b) => a.rank - b.rank)
        .map(({ key, name }) => choice(key, name, false)),
    }),
    choiceColour: (key) => groups.get(key)?.colour ?? null,
    value: releaseIn(releaseOfCycle),
    live: (draft) => releaseIn(liveReleaseOfCycle)(draft.live),
    changedElsewhere: (feature) =>
      cycleOf(feature)
        .map((cycle) => releaseChanges?.get(cycle))
        .find((change) => change !== undefined),
    change: () => ({}),
  };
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
      releaseColumnKey,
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
    {
      ...field<Feature>("targetCycle", planColumnNames.targetCycle, "choice", {
        choices: choices.cycles,
        emptyLabel: "Later",
      }),
      value: cycleOf,
      live: (draft) => cycleOf(draft.live),
      change: (value) => targetOf((value as string[]).at(0)),
    },
    startColumn(choices.cycles),
    releaseColumn(choices),
    ...(choices.teamSize === undefined
      ? []
      : [
          teamSizeColumn<Feature>(
            choices.teamSize,
            featureSpan(choices.streams),
            ["estimateHours", "startCycle", "targetCycle"],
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
    const [cycle = ""] = cycleOf(feature);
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
  column.key !== releaseColumnKey;

// Why a feature with allocations can't be removed. Being staffed, an allocation giving it a month,
// stands for having allocations, which the plan doesn't send.
export const allocatedFeatureWords =
  "This feature has allocations, so cancel it instead.";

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
    // Allocations keep a feature first, as the server checks them first.
    removeTurnedOff: (feature) =>
      feature.staffed
        ? allocatedFeatureWords
        : removeTurnedOffBy(featureKeptBy(choices, feature.id), "feature"),
  });
  return edits.coloursFeatures === true
    ? { ...table, formColumns: [colourFormColumn<Feature>(choices)] }
    : table;
}
