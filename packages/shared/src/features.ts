// SPDX-License-Identifier: Apache-2.0

// Features, the planned work on the roadmap: their fields, and the warnings a feature raises.

import { z } from "zod";
import { daySchema, monthSchema } from "./days.ts";
import {
  draftStateSchema,
  recordDraftSchema,
  sharedDraftOf,
} from "./drafts.ts";
import { effortHoursSchema } from "./effort.ts";
import {
  plannedColumnValues,
  givenColumnValues,
  shownColumnValues,
  valuesSchema,
} from "./column-values.ts";
import { byMeaning, type Meaning } from "./lists.ts";
import { paletteColourSchema } from "./palette.ts";
import {
  optionalText,
  picked,
  recordName,
  recordShape,
} from "./record-fields.ts";

// The keys of a feature's own built-in fields.
export const featureColumnKeys = [
  "name",
  "statusId",
  "description",
  "note",
  "customerIds",
  "priorityId",
  "neededBy",
  "estimateHours",
  "sizeId",
  "riskId",
  "startCycle",
  "targetCycle",
  "featureTeamId",
] as const;

export const featureLengths = { description: 200 } as const;

// Whether a feature's status commits to it: planned or being worked on, rather than possible, done
// or cancelled.
export const isCommitted = byMeaning(
  {
    proposed: false,
    open: false,
    hired: false,
    left: false,
    possible: false,
    planned: true,
    "in-progress": true,
    done: false,
    cancelled: false,
  },
  false,
);

// A committed feature needs a feature team to own it; a possible one need not have one yet, and a
// done or cancelled one raises no warnings.
export const needsFeatureTeam = (
  meaning: Meaning | undefined,
  featureTeamId: string | null,
): boolean => featureTeamId === null && isCommitted(meaning);

// A committed feature with no month allocated is Not staffed.
export const needsStaffing = (
  meaning: Meaning | null | undefined,
  staffed: boolean,
): boolean => !staffed && isCommitted(meaning);

// The meanings of a status that say how far a feature has come, furthest first. Other meanings,
// such as cancelled, say it won't be delivered.
export const progressMeanings = [
  "done",
  "in-progress",
  "planned",
  "possible",
] as const satisfies readonly Meaning[];

export type ProgressMeaning = (typeof progressMeanings)[number];

const isProgress = (
  meaning: Meaning | null | undefined,
): meaning is ProgressMeaning =>
  progressMeanings.some((progress) => progress === meaning);

// The features targeting a stream's cycle, by what their status means, each in the order given;
// those whose status means something else are left out.
export function featuresByMeaning<
  Targeting extends Pick<
    Feature,
    "statusId" | "targetStreamId" | "targetCycle"
  >,
>(
  features: readonly Targeting[],
  cycle: { streamId: string; startsOn: string },
  meaningOf: (statusId: string) => Meaning | null | undefined,
): Record<ProgressMeaning, Targeting[]> {
  const byMeaning: Record<ProgressMeaning, Targeting[]> = {
    done: [],
    "in-progress": [],
    planned: [],
    possible: [],
  };
  for (const feature of features) {
    const meaning = meaningOf(feature.statusId);
    if (
      feature.targetStreamId === cycle.streamId &&
      feature.targetCycle === cycle.startsOn &&
      isProgress(meaning)
    ) {
      // The meaning is one of the record's own keys.
      // eslint-disable-next-line security/detect-object-injection
      byMeaning[meaning].push(feature);
    }
  }
  return byMeaning;
}

// The draft of a record holding added columns' values, naming those columns as a person's draft
// does: by column, with their live values held by type beside the live values of its own fields.
const valuedLiveSchema = z
  .object({
    values: valuesSchema,
    ...givenColumnValues,
  })
  .loose();

export const valuedDraftSchema = recordDraftSchema.extend({
  live: valuedLiveSchema,
  shared: sharedDraftOf(valuedLiveSchema),
});

export type ValuedDraft = z.infer<typeof valuedDraftSchema>;

// A record of a table that takes added columns, with its values in them, as a draft makes it.
export const valuedRecordShape = {
  ...recordShape,
  draft: valuedDraftSchema.optional(),
  values: valuesSchema,
  ...shownColumnValues,
};

// The mark of a draft changing a value another record holds: whether it waits or was rejected, and
// whether it is the reader's own change, not yet published, taking back the published draft or not.
export const staffedDraftSchema = z.object({
  state: draftStateSchema,
  unpublished: z.literal(true).optional(),
  takesBack: z.literal(true).optional(),
});

export type StaffedDraft = z.infer<typeof staffedDraftSchema>;

// The planning fields a feature and an activity share, as a draft makes them.
export const planningShape = {
  ...valuedRecordShape,
  name: z.string(),
  statusId: z.string(),
  priorityId: z.string().nullable(),
  sizeId: z.string().nullable(),
  riskId: z.string().nullable(),
  neededBy: z.string().nullable(),
  estimateHours: z.number().nullable(),
  featureTeamId: z.string().nullable(),
  // Its own colour, or null while it shows its feature team's. No draft changes it.
  colour: paletteColourSchema.nullable(),
  description: z.string().nullable(),
  note: z.string().nullable(),
  // Whether any allocation gives it a month, as drafts make the allocations, and as they are live:
  // a fact about the work, seen by all who see it, though the allocations aren't.
  staffed: z.boolean(),
  staffedLive: z.boolean(),
  // Where the two differ, the marks of the allocations' drafts that make them, each told once, which
  // say only how the drafts stand, never whose allocations they are.
  staffedDrafts: z.array(staffedDraftSchema).optional(),
};

// A feature as its draft makes it. A target cycle is known by its stream and the day it starts, and
// a start cycle the same way, on the target cycle's schedule; with none, it starts in its target cycle.
export const featureSchema = z.object({
  ...planningShape,
  customerIds: z.array(z.string()),
  targetStreamId: z.string().nullable(),
  targetCycle: z.string().nullable(),
  startStreamId: z.string().nullable(),
  startCycle: z.string().nullable(),
});

export type Feature = z.infer<typeof featureSchema>;

// The planning fields a feature and an activity are added and changed with. One added without a
// status starts in the first status offered that means Possible, and one changed without a status
// keeps its own. The note is checked by the server.
export const planningRequestShape = {
  name: recordName,
  statusId: z.uuid().optional(),
  priorityId: z.uuid().nullable().default(null),
  sizeId: z.uuid().nullable().default(null),
  riskId: z.uuid().nullable().default(null),
  neededBy: monthSchema.nullable().default(null),
  estimateHours: effortHoursSchema.nullable().default(null),
  featureTeamId: z.uuid().nullable().default(null),
  // Its own colour, read only on adding it: no draft changes a colour, which is set on its own.
  colour: paletteColourSchema.nullable().default(null),
  description: optionalText(featureLengths.description),
  note: z.string().nullable().default(null),
  ...plannedColumnValues,
};

// A cycle a feature is planned in, by its schedule and the day it starts.
const cycleRequest = z
  .object({ streamId: z.uuid(), cycle: daySchema })
  .nullable()
  .default(null);

// A feature's cycles as a release's: its schedule, and its first and last cycles, from its start cycle
// to its target cycle, either alone being both; none for a feature with neither.
export const featureCycles = (
  feature: Pick<
    Feature,
    "startStreamId" | "startCycle" | "targetStreamId" | "targetCycle"
  >,
): { streamId: string; firstCycle: string; lastCycle: string } | undefined => {
  const streamId = feature.targetStreamId ?? feature.startStreamId;
  const firstCycle = feature.startCycle ?? feature.targetCycle;
  const lastCycle = feature.targetCycle ?? feature.startCycle;
  return streamId === null || firstCycle === null || lastCycle === null
    ? undefined
    : { streamId, firstCycle, lastCycle };
};

// A cycle as a feature's request names it, from its schedule and the day it starts, or none.
export const cycleNamed = (
  streamId: string | null,
  cycle: string | null,
): { streamId: string; cycle: string } | null =>
  streamId === null || cycle === null ? null : { streamId, cycle };

// The refusal of a feature's cycle that isn't one of its schedule's.
export const notOfFeatureStream = "Choose a cycle of the feature's schedule";

export const startAfterTarget = "Start cycle is after the Target cycle";

export const targetBeforeStart = "Target cycle is before the Start cycle";

// Why a feature's start and target cycles, each known by its first day, can't be so, named under
// the one changed; none while either is empty or the start isn't after the target.
export function cycleOrderProblem(
  cycles: { start: string | null; target: string | null },
  changed: "start" | "target",
): string | undefined {
  const { start, target } = cycles;
  if (start === null || target === null || start <= target) return undefined;
  return changed === "start" ? startAfterTarget : targetBeforeStart;
}

export const featureRequestSchema = z.object({
  ...planningRequestShape,
  customerIds: picked,
  target: cycleRequest,
  start: cycleRequest,
});

export type FeatureRequest = z.infer<typeof featureRequestSchema>;
