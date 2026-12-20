// SPDX-License-Identifier: Apache-2.0

// Release streams, their cycle patterns and their releases, with their drafts.

import { z } from "zod";
import { namesTooLong } from "./refusal-words.ts";
import type { Permission } from "./access.ts";
import {
  type Cycle,
  cycleUnitSchema,
  laterCyclesSchema,
  longestCycle,
  longestCycleIn,
  type ScheduleEnd,
} from "./cycles.ts";
import { changedColumnValues } from "./column-values.ts";
import { daySchema } from "./days.ts";
import { recordDraftSchema } from "./drafts.ts";
import { valuedRecordShape } from "./features.ts";
import { paletteColourSchema } from "./palette.ts";
import { unseenKeyKinds } from "./record-keys.ts";
import { planColumnsSchema } from "./projects.ts";
import { plainName } from "./text.ts";

export const releaseLengths = {
  name: 40,
  naming: 40,
} as const;

// A schedule's cycle or release named with its schedule, such as Platform: Harbor 1.
export const withSchedule = (stream: { name: string }, name: string): string =>
  `${stream.name}: ${name}`;

// How drafts and decisions name a stream, a change of its cycles, and a release, in the server and
// the browser alike, each giving a day in its own words.
export const planSubjects = {
  stream: (stream: string) => `the schedule ${stream}`,
  pattern: (stream: string, startsOnInWords: string) =>
    `the cycles of ${stream} from ${startsOnInWords}`,
  release: (release: string, stream: string) =>
    `the release ${release} in ${stream}`,
};

// What a reader who doesn't see a release is told one is.
export const unseenRelease = unseenKeyKinds.release;

export const shipsBeforeStart =
  "A release can't ship before its first cycle starts.";

const day = daySchema;

export const cycleSchema: z.ZodType<Cycle> = z.object({
  startsOn: z.string(),
  endsOn: z.string(),
  name: z.string(),
  months: z.array(z.object({ month: z.string(), share: z.number() })),
});

export const cyclePatternSchema = z.object({
  id: z.string(),
  startsOn: z.string(),
  length: z.number().int(),
  unit: cycleUnitSchema,
  naming: z.string(),
  draft: recordDraftSchema.optional(),
});

export type CyclePattern = z.infer<typeof cyclePatternSchema>;

// The keys of the Releases table's own columns, in its order.
export const releaseColumnKeys = [
  "name",
  "schedule",
  "shipsOn",
  "cycles",
  "features",
  "activityIds",
  "status",
] as const;

export const releaseSchema = z.object({
  ...valuedRecordShape,
  name: z.string(),
  // The days the release's first and last cycles start.
  firstCycle: z.string(),
  lastCycle: z.string(),
  // Null when the release ships at the end of its last cycle.
  shipsOn: z.string().nullable(),
  // Null when the release is shown in the default colour.
  colour: paletteColourSchema.nullable(),
  // The release's note, as Markdown, or null when it has none.
  note: z.string().nullable(),
});

export type Release = z.infer<typeof releaseSchema>;

// The keys of the Schedules table's own columns, in its order.
export const scheduleColumnKeys = [
  "name",
  "currentCycle",
  "cycleStarts",
  "cycleEnds",
  "features",
  "nextRelease",
  "releaseDate",
  "lengthNow",
  "endsOn",
] as const;

// A stream as its draft, if any, makes it, with its patterns, its cycles as those patterns make
// them, and its releases, each as its draft makes it, by the day it starts. A draft that removes a
// record shows it as it is.
export const releaseStreamSchema = z.object({
  ...valuedRecordShape,
  name: z.string(),
  retired: z.boolean(),
  // How far the server lays the cycles out: two years from today, or further where a record reaches.
  cyclesUntil: z.string(),
  // The stream's last day, which cuts its last cycle short, or null while it keeps going.
  endsOn: z.string().nullable(),
  patterns: z.array(cyclePatternSchema),
  cycles: z.array(cycleSchema),
  // Its cycles as they are live, where drafts of its patterns or plan change them.
  liveCycles: z.array(cycleSchema).optional(),
  // Its cycles as everyone else sees them, where the reader's private changes make others.
  publishedCycles: z.array(cycleSchema).optional(),
  releases: z.array(releaseSchema),
});

export type ReleaseStream = z.infer<typeof releaseStreamSchema>;

// Every stream, in order, with the columns added to Releases and Schedules, and whether the user may
// change streams and their patterns, and releases.
export const releaseStreamsSchema = z.object({
  streams: z.array(releaseStreamSchema),
  releaseColumns: planColumnsSchema,
  scheduleColumns: planColumnsSchema,
  canEditStreams: z.boolean(),
  canEditReleases: z.boolean(),
});

export type ReleaseStreams = z.infer<typeof releaseStreamsSchema>;

export const releaseStreamRequestSchema = z.object({
  name: plainName(releaseLengths.name),
});

export type ReleaseStreamRequest = z.infer<typeof releaseStreamRequestSchema>;

// A change to a schedule's or release's values in added columns, each column named replaced.
export const columnValuesRequestSchema = z.object(changedColumnValues);

export type ColumnValuesRequest = z.infer<typeof columnValuesRequestSchema>;

// A schedule added, with its values in added columns.
export const releaseStreamAddingSchema =
  releaseStreamRequestSchema.extend(changedColumnValues);

export type ReleaseStreamAdding = z.infer<typeof releaseStreamAddingSchema>;

// A schedule's last day, or null to keep going.
export const scheduleEndRequestSchema = z.object({
  endsOn: day.nullable(),
}) satisfies z.ZodType<ScheduleEnd>;

export const cyclePatternRequestSchema = z
  .object({
    startsOn: day,
    length: z.number().int().min(1),
    unit: cycleUnitSchema,
    naming: plainName(releaseLengths.naming, "Names are too long."),
  })
  .refine(
    ({ length, unit }) => length <= longestCycleIn(unit),
    "A cycle can be at most two years long.",
  );

export type CyclePatternRequest = z.infer<typeof cyclePatternRequestSchema>;

export const releaseRequestSchema = z
  .object({
    name: plainName(releaseLengths.name),
    firstCycle: day,
    lastCycle: day,
    shipsOn: day.nullable().default(null),
    colour: paletteColourSchema.nullable().default(null),
  })
  .refine(
    ({ firstCycle, lastCycle }) => lastCycle >= firstCycle,
    "A release's last cycle can't come before its first.",
  )
  .refine(
    ({ firstCycle, shipsOn }) => shipsOn === null || shipsOn >= firstCycle,
    shipsBeforeStart,
  );

export type ReleaseRequest = z.infer<typeof releaseRequestSchema>;

// A release added, with its values in added columns.
export const releaseAddingSchema =
  releaseRequestSchema.safeExtend(changedColumnValues);

export type ReleaseAdding = z.infer<typeof releaseAddingSchema>;

// A release's note, as Markdown, which the server checks; null or an empty note removes it.
export const releaseNoteRequestSchema = z.object({
  note: z.string().nullable(),
});

export type ReleaseNoteRequest = z.infer<typeof releaseNoteRequestSchema>;

// A new length for one cycle, in the unit of the pattern that makes it, which the server checks
// against that unit's longest cycle.
export const cycleLengthRequestSchema = z.object({
  length: z.number().int().min(1).max(longestCycle.weeks),
  later: laterCyclesSchema,
});

export type CycleLengthRequest = z.infer<typeof cycleLengthRequestSchema>;

// What a release's place among its stream's cycles depends on.
export interface ReleaseCycles {
  name: string;
  firstCycle: string;
  lastCycle: string;
  shipsOn: string | null;
}

export interface ReleaseMove<Moved extends ReleaseCycles> {
  release: Moved;
  firstCycle: string;
  lastCycle: string;
}

// Whether a refusal of a change of cycles may name the releases and features it is about, which are
// seen with View Features alone; to anyone else it says what's wrong without naming them.
export const namesPlannedWork = (permissions: readonly Permission[]) =>
  permissions.includes("features:view");

// The releases that move with their cycles when a stream's cycles change, given where each cycle
// now starts, each with the cycles it moves to; or why the change cannot be made: a release would
// include a cycle no longer made, or start after its Ships on day.
export function movedReleases<Moved extends ReleaseCycles>(
  releases: readonly Moved[],
  moved: ReadonlyMap<string, string | undefined>,
  until: string,
  stream: string,
  permissions: readonly Permission[],
): { moves: ReleaseMove<Moved>[] } | { problem: string } {
  const named = namesPlannedWork(permissions);
  const moves: ReleaseMove<Moved>[] = [];
  for (const release of releases) {
    const firstCycle = moved.get(release.firstCycle);
    const lastCycle = moved.get(release.lastCycle);
    if (firstCycle === release.firstCycle && lastCycle === release.lastCycle) {
      continue;
    }
    if (firstCycle === undefined || lastCycle === undefined) {
      return {
        problem: `${named ? release.name : "Work planned on these cycles"} would move past ${until}, the day ${stream} ends.`,
      };
    }
    if (release.shipsOn !== null && firstCycle > release.shipsOn) {
      return {
        problem: named
          ? `${release.name} would start after it ships on ${release.shipsOn}.`
          : "Work planned on these cycles would start after the day it ships.",
      };
    }
    moves.push({ release, firstCycle, lastCycle });
  }
  return { moves };
}
