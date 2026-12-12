// SPDX-License-Identifier: Apache-2.0

// A work's team size and the day a team ends it, the rules every table and calculated column
// showing one shares.

import type { Calculation, DaySource } from "./calculations.ts";
import { lastDayOfMonth } from "./cycles.ts";
import { type Activity, activityEnd } from "./activities.ts";
import { isDay, isMonth, monthNumber, monthOf } from "./days.ts";
import { durationLimit, plusDuration } from "./durations.ts";
import { type Feature, featureCycles } from "./features.ts";
import {
  allocationHours,
  cycleMonthsOf,
  effortNeeded,
  focusedHours,
} from "./forecast.ts";
import type { TeamSizeSettings } from "./planning-settings.ts";
import type { SpanEndName, TeamSize } from "./team-size-schema.ts";
import type { ReleaseStream } from "./releases.ts";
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

// The parts of a working day an end date's division is rounded to before a part day counts whole.
const dayParts = 1_000_000;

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

// A feature's first and last cycles' months, from its start cycle to its target cycle, either alone
// being both; none without a cycle, or for one its schedule doesn't hold.
export function featureCycleMonths(
  feature: Pick<
    Feature,
    "startStreamId" | "startCycle" | "targetStreamId" | "targetCycle"
  >,
  streams: readonly Pick<ReleaseStream, "id" | "cycles" | "liveCycles">[],
): { first: string[]; last: string[] } | undefined {
  const cycles = featureCycles(feature);
  if (cycles === undefined) return undefined;
  const first = cycleMonthsOf(cycles.streamId, cycles.firstCycle, streams);
  const last = cycleMonthsOf(cycles.streamId, cycles.lastCycle, streams);
  return first === undefined || last === undefined
    ? undefined
    : { first, last };
}

// The day a team of so many people ends a work's effort from a start: the working days the effort
// with its buffer takes them, any part of one counted whole, from the start day as the first, as a
// Calculated date counts. None without effort or a team.
export function teamEndDay(
  estimateHours: number | null,
  start: SpanEnd,
  people: number | null,
  settings: TeamSizeSettings,
):
  | {
      day: string;
      first: string;
      workingDays: number;
      people: number;
      hoursEach: number;
      bufferPercent: number;
    }
  | undefined {
  const needed = effortNeeded(estimateHours, settings.bufferPercent);
  if (needed === undefined || people === null || people <= 0) return undefined;
  const hoursEach = focusedHours(settings, 1);
  // Rounded first, so a division that is whole but for floating point isn't counted a day longer.
  const days =
    Math.round((needed / (people * hoursEach)) * dayParts) / dayParts;
  const workingDays = Math.ceil(days);
  // No longer than a Calculated date may add, so a tiny team doesn't count days for ever.
  if (workingDays > durationLimit) return undefined;
  const first = firstDay(start);
  return {
    day: plusDuration(
      first,
      { amount: workingDays, unit: "wd" },
      settings.workingDays,
    ),
    first,
    workingDays,
    people,
    hoursEach,
    bufferPercent: settings.bufferPercent,
  };
}

// The span a column's value covers: a day's own, a month's whole, or a cycle's months, found by its
// value; none for any other value.
export function spanOfValue(
  value: string,
  cycleMonths: (value: string) => readonly string[] | undefined,
): TeamSpan | undefined {
  if (isDay(value)) return { start: { day: value }, end: { day: value } };
  if (isMonth(value)) {
    return { start: { month: value }, end: { month: value } };
  }
  const months = cycleMonths(value);
  return months === undefined ? undefined : cycleSpan(months, months);
}

// The span several values cover together, such as a lookup's: from the earliest first day to the
// latest last day; none for none.
export function widestSpan(spans: readonly TeamSpan[]): TeamSpan | undefined {
  const [first, ...rest] = spans;
  if (first === undefined) return undefined;
  return rest.reduce(
    (wide, span) => ({
      start:
        firstDay(span.start) < firstDay(wide.start) ? span.start : wide.start,
      end: lastDay(span.end) > lastDay(wide.end) ? span.end : wide.end,
    }),
    first,
  );
}

// A row's values a team size or end date works from: the span each date column covers, as its
// first and last ends (a day both, or a cycle's or month's months), and each Effort, Number or
// Calculated team size column's amount.
export interface TeamInputs {
  ends: (column: string) => { start: SpanEnd; end: SpanEnd } | undefined;
  amount: (column: string) => number | undefined;
}

// Where a team size starts or ends on a row: a column's first end as a start and its last as an
// end, a fixed day, or today.
const spanEndOf = (
  source: DaySource,
  row: TeamInputs,
  today: string,
  side: "start" | "end",
): SpanEnd | undefined => {
  if ("column" in source) {
    const ends = row.ends(source.column);
    // eslint-disable-next-line security/detect-object-injection -- one of the two sides
    return ends?.[side];
  }
  return { day: "day" in source ? source.day : today };
};

// A Calculated team size on a row, or none without effort, a start or an end.
export function calculatedTeamSize(
  calculation: Calculation,
  row: TeamInputs,
  today: string,
  settings: TeamSizeSettings,
) {
  if (!("effort" in calculation && "end" in calculation)) return undefined;
  const start = spanEndOf(calculation.start, row, today, "start");
  const end = spanEndOf(calculation.end, row, today, "end");
  const effort = row.amount(calculation.effort.column);
  if (start === undefined || end === undefined || effort === undefined) {
    return undefined;
  }
  return teamSize(effort, { start, end }, settings);
}

// A Calculated end date on a row, or none without a start, effort or team.
export function calculatedEndDay(
  calculation: Calculation,
  row: TeamInputs,
  today: string,
  settings: TeamSizeSettings,
) {
  if (!("team" in calculation)) return undefined;
  const start = spanEndOf(calculation.start, row, today, "start");
  const effort = row.amount(calculation.effort.column);
  const { team } = calculation;
  const people = "column" in team ? row.amount(team.column) : team.people;
  if (start === undefined || effort === undefined || people === undefined) {
    return undefined;
  }
  return teamEndDay(effort, start, people, settings);
}
