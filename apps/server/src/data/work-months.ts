// SPDX-License-Identifier: Apache-2.0

// The span of a feature or activity, which the hours its allocations give it are counted over and its
// team size is worked out over.

import {
  activityEnd,
  type Cycle,
  cyclesOf,
  featureCycles,
  monthOf,
  projectDates,
  type SpanEnd,
  type SpanEndName,
  type TeamSpan,
} from "@fathom/shared";
import { isDeepStrictEqual } from "node:util";
import type { Recorded } from "./draft-records.ts";
import { milestoneDays } from "./project-kinds.ts";
import { keptVersion, type RecordsState, stateOf } from "./record-state.ts";
import { text } from "./reporting.ts";
import { endsOnIn, livePatterns, streamPatterns } from "./stream-cycles.ts";

// Approved, or as drafts make them.
export type Side = "live" | "drafted";

const recordIn = (
  state: RecordsState,
  type: "release" | "release-stream",
  id: string,
  side: Side,
): Recorded | undefined =>
  side === "live"
    ? stateOf(state, type).live.get(id)
    : keptVersion(state, type, id);

// A cycle of a schedule, approved or as drafts make it; none when the schedule has no such cycle.
function cycleIn(
  state: RecordsState,
  streamId: string | null,
  cycle: string | null,
  side: Side,
): Cycle | undefined {
  if (streamId === null || cycle === null) return undefined;
  const patterns =
    side === "live"
      ? livePatterns(state, streamId)
      : streamPatterns(state, streamId).map(({ pattern }) => pattern);
  const endsOn = endsOnIn(
    recordIn(state, "release-stream", streamId, side) ?? {},
  );
  return cyclesOf(patterns, cycle, endsOn).find(
    ({ startsOn }) => startsOn === cycle,
  );
}

const firstMonthOf = (cycle: Cycle) => monthOf(cycle.startsOn);

const lastMonthOf = (cycle: Cycle) => monthOf(cycle.endsOn);

// A work's span: the month its allocations' hours are counted from, none to count each from its own
// first month, and the month they are counted to, none for work with no dates; with what its
// team size is worked out over, and what its ends are read from, where it has both.
export interface WorkSpan {
  firstMonth: string | null;
  lastMonth: string | null;
  span?: TeamSpan;
  ends?: { start: SpanEndName; end: SpanEndName };
}

const noSpan: WorkSpan = { firstMonth: null, lastMonth: null };

// A feature's span, from its Start cycle's first month, or its Target cycle's without one, to its
// Target cycle's last; none without a Target cycle, or for a feature drafted to be added.
export function featureSpan(
  state: RecordsState,
  feature: Recorded | undefined,
  side: Side,
): WorkSpan {
  const startCycle = text(feature?.startCycle);
  const cycles = featureCycles({
    startStreamId: text(feature?.startStreamId),
    startCycle,
    targetStreamId: text(feature?.targetStreamId),
    targetCycle: text(feature?.targetCycle),
  });
  if (cycles === undefined || text(feature?.targetCycle) === null) {
    return noSpan;
  }
  const last = cycleIn(state, cycles.streamId, cycles.lastCycle, side);
  if (last === undefined) return noSpan;
  const start = cycleIn(state, cycles.streamId, cycles.firstCycle, side);
  const first = start ?? last;
  const end: SpanEndName = { field: "targetCycle", cycle: last.name };
  return {
    firstMonth: firstMonthOf(first),
    lastMonth: lastMonthOf(last),
    span: {
      start: { month: firstMonthOf(first) },
      end: { month: lastMonthOf(last) },
    },
    ends: {
      start:
        startCycle === null || start === undefined
          ? end
          : { field: "startCycle", cycle: first.name },
      end,
    },
  };
}

// An activity's end, as the shared rule reads it, with what it is read from: the month it is needed
// by, else its project's last milestone's day, for a reader who reads projects, or its release's
// last cycle's month; none with neither, or for one drafted to be added.
function activityEndIn(
  state: RecordsState,
  activity: Recorded | undefined,
  side: Side,
  { readsProjects, today }: { readsProjects: boolean; today: string },
): { end: SpanEnd; name: SpanEndName } | undefined {
  const end = activityEnd({
    neededBy: text(activity?.neededBy),
    projectId: text(activity?.projectId),
    releaseId: text(activity?.releaseId),
  });
  switch (end?.from) {
    case undefined:
      return undefined;
    case "neededBy":
      return { end: { month: end.month }, name: { field: "neededBy" } };
    case "project": {
      if (!readsProjects) return undefined;
      const { live, drafted } = milestoneDays(state, end.projectId);
      const last = projectDates(side === "live" ? live : drafted, today).last;
      return last === null
        ? undefined
        : { end: { day: last }, name: { field: "project" } };
    }
    case "release": {
      const release = recordIn(state, "release", end.releaseId, side);
      const cycle = cycleIn(
        state,
        text(release?.streamId),
        text(release?.lastCycle),
        side,
      );
      return cycle === undefined
        ? undefined
        : {
            end: { month: lastMonthOf(cycle) },
            name: { field: "release", cycle: cycle.name },
          };
    }
  }
}

// An activity's span, from its Start month to its end; a Start after its end is left out, as the
// forecast leaves it out.
export function activitySpan(
  state: RecordsState,
  activity: Recorded | undefined,
  side: Side,
  reads: { readsProjects: boolean; today: string },
): WorkSpan {
  const ending = activityEndIn(state, activity, side, reads);
  const lastMonth =
    ending === undefined
      ? null
      : "month" in ending.end
        ? ending.end.month
        : monthOf(ending.end.day);
  const start = text(activity?.startMonth);
  const firstMonth =
    start !== null && lastMonth !== null && start > lastMonth ? null : start;
  if (ending === undefined || firstMonth === null) {
    return { firstMonth, lastMonth };
  }
  return {
    firstMonth,
    lastMonth,
    span: { start: { month: firstMonth }, end: ending.end },
    ends: { start: { field: "startMonth" }, end: ending.name },
  };
}

// A work's effort approved, and as drafts make it where they change it: by a waiting draft of the
// work, or by drafts of what its span is read from, such as its project's milestones.
export const effortSides = <Effort>(
  live: Effort,
  drafted: Effort,
  waiting: boolean,
): { live: Effort; drafted?: Effort } =>
  waiting || !isDeepStrictEqual(drafted, live) ? { live, drafted } : { live };
