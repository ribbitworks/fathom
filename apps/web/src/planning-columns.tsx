// SPDX-License-Identifier: Apache-2.0

// The columns features and activities share, for the planning fields they share, and the groups
// those columns put their rows in.

import {
  type Activity,
  type EffortConversions,
  type Feature,
  featureLengths,
  isCommitted,
  type Meaning,
  needsFeatureTeam,
  planColumnNames,
} from "@fathom/shared";
import { formatMonth } from "./day-formats.ts";
import { effortColumn } from "./effort-column.tsx";
import { choice } from "./lists.ts";
import {
  field,
  firstStatus,
  nameColumn,
  type PlanChange,
} from "./plan-table.tsx";
import type { TableChoices } from "./projects.ts";
import { type Column, type RowGrouping } from "./record-table.ts";
import { rankOfNone } from "./row-groups.ts";

// The planned work whose rows these columns draw.
export type Planned = Feature | Activity;

// The estimate of a feature or an activity, kept in hours and shown in the unit the view names. A
// record's effort is what its rows are most often added up by.
export const estimateColumn = <Rec extends Planned>(
  conversions: EffortConversions | undefined,
): Column<Rec, PlanChange> =>
  effortColumn<Rec, PlanChange>(
    field<Rec>("estimateHours", planColumnNames.estimateHours, "number"),
    {
      hoursIn: (holder) => (holder as Partial<Planned>).estimateHours,
      saved: (estimateHours) => ({ estimateHours }),
    },
    conversions,
    { addedUpAtFirst: true },
  );

export const staffedColumnKey = "staffed";

export const staffedChoices = { yes: "yes", no: "no" } as const;

// Yes or No for committed work, whether any allocation gives it a month, and empty for others,
// worked out rather than entered, so Not staffed is a plain filter.
function staffedColumn<Rec extends Planned>(
  meaningOf: ReadonlyMap<string, Meaning | null | undefined>,
): Column<Rec, PlanChange> {
  const staffedOf = ({
    statusId,
    staffed,
  }: Pick<Planned, "statusId" | "staffed">) => {
    if (!isCommitted(meaningOf.get(statusId))) return [];
    return [staffed ? staffedChoices.yes : staffedChoices.no];
  };
  return {
    ...field<Rec>(staffedColumnKey, "Staffed", "choice", {
      readOnly: true,
      emptyLabel: "Not committed",
      choices: [
        choice(staffedChoices.yes, "Yes", false),
        choice(staffedChoices.no, "No", false),
      ],
    }),
    value: staffedOf,
    // Allocations' drafts change it, never the record's own, so its draft never names it.
    live: () => [],
    change: () => ({}),
  };
}

// The rows' groups: each month work is needed by, earliest first, then those with none.
export const byNeededBy: RowGrouping<Planned> = {
  key: "neededBy",
  label: "Needed by",
  holds: "time",
  of: ({ neededBy }) => [
    neededBy === null
      ? { key: "no-date", label: "No date", rank: rankOfNone }
      : {
          key: neededBy,
          label: formatMonth(neededBy),
          rank: Number(neededBy.replace("-", "")),
        },
  ],
};

// The words for a record with no feature team, as its empty value and as the warning in its place.
const noFeatureTeam = "No feature team";

// The columns of the planning fields features and activities share, in no order of their own: each
// table orders them as its details' groups do. A record's feature team is changed only by those who
// edit feature teams.
export function planningColumns<Rec extends Planned>(
  choices: Pick<
    TableChoices,
    | "featureStatuses"
    | "priorities"
    | "sizes"
    | "risks"
    | "featureTeams"
    | "featureTeamColours"
    | "effortConversions"
  >,
  { editsFeatureTeams = false }: { editsFeatureTeams?: boolean } = {},
): Column<Rec, PlanChange>[] {
  const meaningOf = new Map(
    choices.featureStatuses.map(({ id, meaning }) => [id, meaning]),
  );
  return [
    nameColumn<Rec>(),
    {
      ...field<Rec>("statusId", planColumnNames.statusId, "choice", {
        required: true,
        choices: choices.featureStatuses,
      }),
      newRowValue: () => firstStatus(choices.featureStatuses, "possible"),
    },
    field<Rec>("priorityId", planColumnNames.priorityId, "choice", {
      choices: choices.priorities,
    }),
    field<Rec>("sizeId", planColumnNames.sizeId, "choice", {
      choices: choices.sizes,
    }),
    field<Rec>("riskId", planColumnNames.riskId, "choice", {
      choices: choices.risks,
    }),
    field<Rec>("neededBy", planColumnNames.neededBy, "month"),
    field<Rec>("description", planColumnNames.description, "text", {
      maxLength: featureLengths.description,
    }),
    field<Rec>("note", planColumnNames.note, "note"),
    estimateColumn<Rec>(choices.effortConversions),
    staffedColumn<Rec>(meaningOf),
    {
      ...field<Rec>("featureTeamId", planColumnNames.featureTeamId, "choice", {
        choices: choices.featureTeams,
        emptyLabel: noFeatureTeam,
      }),
      choiceColour: (id) => choices.featureTeamColours.get(id) ?? null,
      status: (record) =>
        needsFeatureTeam(meaningOf.get(record.statusId), record.featureTeamId)
          ? {
              words: noFeatureTeam,
              spoken: "it needs a feature team to own it",
            }
          : undefined,
      readOnlyOn: () => !editsFeatureTeams,
    },
  ];
}
