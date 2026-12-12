// SPDX-License-Identifier: Apache-2.0

// A work's team size, the rule every table showing one shares.

import { lastDayOfMonth } from "./cycles.ts";
import { type Activity, activityEnd } from "./activities.ts";
import { monthNumber, monthOf } from "./days.ts";
import { allocationHours, effortNeeded, focusedHours } from "./forecast.ts";
import type { TeamSizeSettings } from "./planning-settings.ts";
import type { SpanEndName, TeamSize } from "./team-size-schema.ts";
import { workingDaysBetween } from "./working-week.ts";

// One end of a span: a whole month, such as a cycle's or Needed by's, or a day. A month counts from
// its first day as a start and to its last day as an end.
export type SpanEnd = { month: string } | { day: string };

export interface TeamSpan {
  start: SpanEnd;
  end: SpanEnd;
}

// A team size, with what it was worked out over, as the schema sent with it gives it.
export {
  type SpanEndName,
  type TeamSize,
  teamSizeSchema,
} from "./team-size-schema.ts";

// Team sizes are shown to one decimal.
const tenths = 10;

const toTenths = (value: number) => Math.round(value * tenths) / tenths;

const firstDay = (end: SpanEnd) =>
  "month" in end ? `${end.month}-01` : end.day;

const lastDay = (end: SpanEnd) =>
  "month" in end ? lastDayOfMonth(`${end.month}-01`) : end.day;

// The span counted in whole months, when both ends are months, or in working days.
function counted(span: TeamSpan, settings: TeamSizeSettings) {
  const { start, end } = span;
  if ("month" in start && "month" in end) {
    return {
      months: monthNumber(end.month) - monthNumber(start.month) + 1,
      hoursEach: allocationHours(settings),
    };
  }
  return {
    workingDays: workingDaysBetween(
      firstDay(start),
      lastDay(end),
      settings.workingDays,
    ),
    hoursEach: focusedHours(settings, 1),
  };
}

// The people a work's effort needs over a span; none without effort, or over a span holding no
// month or working day.
export function teamSize(
  estimateHours: number | null,
  span: TeamSpan,
  settings: TeamSizeSettings,
): TeamSize | undefined {
  const needed = effortNeeded(estimateHours, settings.bufferPercent);
  if (needed === undefined) return undefined;
  const count = counted(span, settings);
  const units = "months" in count ? count.months : count.workingDays;
  if (units <= 0) return undefined;
  return {
    people: toTenths(needed / (units * count.hoursEach)),
    first: firstDay(span.start),
    last: lastDay(span.end),
    ...count,
    bufferPercent: settings.bufferPercent,
  };
}

// A feature's span: from its start cycle's first month to its target cycle's last; none where
// either has no month.
export function cycleSpan(
  startMonths: readonly string[],
  targetMonths: readonly string[],
): TeamSpan | undefined {
  const first = startMonths.at(0);
  const last = targetMonths.at(-1);
  return first === undefined || last === undefined
    ? undefined
    : { start: { month: first }, end: { month: last } };
}

// Where an activity's records say its end falls, as the reader reads them: its project's last
// milestone's day, none without one or for a reader who can't read it, and its release's last cycle.
export interface ActivityEndSources {
  projectLastDay: (projectId: string) => string | null | undefined;
  releaseLastCycle: (
    releaseId: string,
  ) => { name: string; endsOn: string } | undefined;
}

// Where an activity's span ends, and what that end is read from: the month it is needed by, else
// its project's last milestone's day, else its release's last cycle's last month; none with
// neither, or where that project or release gives no end.
export function activitySpanEnd(
  activity: Pick<Activity, "neededBy" | "projectId" | "releaseId">,
  sources: ActivityEndSources,
): { end: SpanEnd; name: SpanEndName } | undefined {
  const end = activityEnd(activity);
  switch (end?.from) {
    case undefined:
      return undefined;
    case "neededBy":
      return { end: { month: end.month }, name: { field: "neededBy" } };
    case "project": {
      const day = sources.projectLastDay(end.projectId);
      return day === null || day === undefined
        ? undefined
        : { end: { day }, name: { field: "project" } };
    }
    case "release": {
      const cycle = sources.releaseLastCycle(end.releaseId);
      return cycle === undefined
        ? undefined
        : {
            end: { month: monthOf(cycle.endsOn) },
            name: { field: "release", cycle: cycle.name },
          };
    }
  }
}

// The people some hours allocated over a span of whole months give, after focus, to one decimal,
// so they compare with its team size; none over a span holding no month.
export const peopleAllocated = (
  hours: number,
  months: number,
  monthHours: number,
): number | undefined =>
  months <= 0 ? undefined : toTenths(hours / (months * monthHours));

// How far the people allocated fall short of a team size, or go over it; none when they match.
export type TeamGap = { short: number } | { over: number };

export function teamGap(
  teamPeople: number,
  allocated: number,
): TeamGap | undefined {
  const gap = toTenths(allocated - teamPeople);
  if (gap === 0) return undefined;
  return gap < 0 ? { short: -gap } : { over: gap };
}
