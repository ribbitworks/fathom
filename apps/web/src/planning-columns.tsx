// SPDX-License-Identifier: Apache-2.0

// The columns features and activities share, for the planning fields they share, and the groups
// those columns put their rows in.

import {
  type Activity,
  type EffortConversions,
  type Feature,
  featureLengths,
  isCommitted,
  knownColour,
  type Meaning,
  monthOf,
  needsFeatureTeam,
  paletteColours,
  type Proposal,
  planColumnNames,
  shownColourOf,
  shownColumnNames,
  type TeamSize,
  type SpanEndName,
  type TeamSizeSettings,
  type TeamSpan,
  teamSize,
} from "@fathom/shared";
import {
  formatDayRange,
  formatMonth,
  formatMonthRange,
} from "./day-formats.ts";
import { effortColumn, type EffortStandIn } from "./effort-column.tsx";
import { choice } from "./lists.ts";
import {
  field,
  firstStatus,
  nameColumn,
  type PlanChange,
} from "./plan-table.tsx";
import type { TableChoices } from "./projects.ts";
import {
  type Column,
  type FormColumn,
  type RowGrouping,
} from "./record-table.ts";
import { colourWords } from "./colours.ts";
import { partsMark } from "./draft-marks.ts";
import { derivedColumn } from "./grid-drafts.ts";
import { count, decimal, decimalTo, percentage } from "./numbers.ts";
import { rankOfNone } from "./row-groups.ts";
import { cycleUnitWords, lengthWords } from "./schedules.ts";
import { Tipped } from "./table-tips.tsx";

// The planned work whose rows these columns draw.
export type Planned = Feature | Activity;

// The estimate of a feature, an activity or a proposal, kept in hours and shown in the unit the view
// names. A feature's or an activity's effort is what its rows are most often added up by.
export const estimateColumn = <Rec extends Planned | Proposal>(
  conversions: EffortConversions | undefined,
  {
    addedUpAtFirst = true,
    standIn,
  }: { addedUpAtFirst?: boolean; standIn?: EffortStandIn | undefined } = {},
): Column<Rec, PlanChange> =>
  effortColumn<Rec, PlanChange>(
    field<Rec>("estimateHours", planColumnNames.estimateHours, "number"),
    {
      hoursIn: (holder) =>
        (holder as { estimateHours?: number | null }).estimateHours,
      saved: (estimateHours) => ({ estimateHours }),
    },
    conversions,
    { addedUpAtFirst, standIn },
  );

export const staffedColumnKey = "staffed";

export const staffedChoices = { yes: "yes", no: "no" } as const;

const staffedLabels = { yes: "Yes", no: "No" } as const;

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
    ...field<Rec>(staffedColumnKey, shownColumnNames.staffed, "choice", {
      readOnly: true,
      emptyLabel: "Not committed",
      choices: [
        choice(staffedChoices.yes, staffedLabels.yes, false),
        choice(staffedChoices.no, staffedLabels.no, false),
      ],
    }),
    value: staffedOf,
    // Allocations' drafts change it, never the record's own, so its draft never names it, and theirs
    // mark it.
    live: () => [],
    changedElsewhere: (record) => {
      const draft = partsMark(record.staffedDrafts ?? []);
      return draft === undefined ||
        record.staffed === record.staffedLive ||
        staffedOf(record).length === 0
        ? undefined
        : {
            draft,
            by: undefined,
            live: undefined,
            was: record.staffedLive ? staffedLabels.yes : staffedLabels.no,
          };
    },
    change: () => ({}),
  };
}

export const teamSizeColumnKey = "teamSize";

// A team size's span, with what its end is where a record's end is read from one of several, such
// as Needed by.
export type TeamSizeSpan = TeamSpan & { endsWith?: string };

// What one end of a work's span is read from, such as Target cycle, 27.3, or Needed by.
export function spanEndWords(name: SpanEndName): string {
  switch (name.field) {
    case "startCycle":
      return `Start cycle, ${name.cycle}`;
    case "targetCycle":
      return `Target cycle, ${name.cycle}`;
    case "release":
      return `release's last cycle, ${name.cycle}`;
    case "startMonth":
      return "Start";
    case "neededBy":
      return "Needed by";
    case "project":
      return "project's last milestone";
  }
}

// What a team size was worked out over, such as Apr 2027 to Sep 2027: 6 months at 128 h a month
// each. Includes a 10% buffer.
export function teamSizeTip(size: TeamSize, endsWith?: string): string {
  const hours = decimal(size.hoursEach);
  const [over, units] =
    "months" in size
      ? [
          formatMonthRange(monthOf(size.first), monthOf(size.last)),
          `${lengthWords(size.months, "months")} at ${hours} h a month each`,
        ]
      : [
          formatDayRange(size.first, size.last),
          `${count(size.workingDays)} working ${cycleUnitWords(size.workingDays, "days")} at ${hours} h a working day each`,
        ];
  const ends = endsWith === undefined ? "" : ` (${endsWith})`;
  const span = `${over}${ends}: ${units}`;
  return size.bufferPercent === 0
    ? span
    : `${span}. Includes a ${percentage(size.bufferPercent)} buffer`;
}

// The people a record's effort needs over its span, to one decimal, worked out rather than entered,
// and empty without effort or a span; its tip says what it was worked out over.
export function teamSizeColumn<Rec extends Planned>(
  settings: TeamSizeSettings,
  spanOf: (record: Rec) => TeamSizeSpan | undefined,
  reads: readonly string[],
): Column<Rec, PlanChange> {
  // Worked out once for each record, since a row is drawn far more often than its record changes.
  const sizes = new WeakMap<Rec, { size: TeamSize; tip: string } | null>();
  const sizeOf = (record: Rec) => {
    const known = sizes.get(record);
    if (known !== undefined) return known;
    const span = spanOf(record);
    const size =
      span === undefined
        ? undefined
        : teamSize(record.estimateHours, span, settings);
    const sized =
      size === undefined
        ? null
        : { size, tip: teamSizeTip(size, span?.endsWith) };
    sizes.set(record, sized);
    return sized;
  };
  const shown = (record: Rec) => sizeOf(record)?.size.people.toString() ?? "";
  return derivedColumn<Rec, Column<Rec, PlanChange>>(
    {
      ...field<Rec>(teamSizeColumnKey, shownColumnNames.teamSize, "number", {
        readOnly: true,
      }),
      value: shown,
      // A draft holds only what it changed, so without its record there is no span to work out.
      live: (draft, record) =>
        record === undefined ? "" : shown({ ...record, ...draft.live }),
      change: () => ({}),
      content: (record) => {
        const sized = sizeOf(record);
        return sized === null ? null : (
          <Tipped tip={sized.tip}>{decimalTo(sized.size.people, 1)}</Tipped>
        );
      },
    },
    reads,
  );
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
    {
      ...nameColumn<Rec>(),
      colour: (record) => plannedColour(choices, record),
      keepsColourPlace: true,
    },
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
      choiceColour: (id) => featureTeamColour(choices, id),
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

// A feature team's colour, none for one the palette no longer has.
export const featureTeamColour = (
  choices: Pick<TableChoices, "featureTeamColours">,
  team: string,
) => knownColour(choices.featureTeamColours.get(team) ?? null);

// A feature's or activity's colour as shown: its own, or else its feature team's.
export const plannedColour = (
  choices: Pick<TableChoices, "featureTeamColours">,
  { colour, featureTeamId }: Planned,
) =>
  shownColourOf(
    colour,
    featureTeamId === null ? null : featureTeamColour(choices, featureTeamId),
  );

// A new feature's or activity's own colour, after its feature team; with none, it takes its team's,
// named by the colour, as its details name it.
export const colourFormColumn = <Rec extends Planned>(
  choices: Pick<TableChoices, "featureTeamColours">,
): FormColumn<Rec, PlanChange> => ({
  after: "featureTeamId",
  column: {
    ...field<Rec>("colour", "Colour", "choice", {
      choices: paletteColours.map((colour) =>
        choice(colour, colourWords(colour), false),
      ),
    }),
    choiceColour: (colour) => colour,
    emptyChoice: ({ featureTeamId }) => {
      const [team] = (featureTeamId ?? []) as readonly string[];
      const colour =
        team === undefined ? null : featureTeamColour(choices, team);
      return {
        colour,
        label: colour === null ? "None" : colourWords(colour),
      };
    },
  },
});
