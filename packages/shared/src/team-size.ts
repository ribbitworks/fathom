// SPDX-License-Identifier: Apache-2.0

// A work's team size, the rule every table showing one shares.

import { lastDayOfMonth } from "./cycles.ts";
import { monthNumber } from "./days.ts";
import { allocationHours, effortNeeded, focusedHours } from "./forecast.ts";
import type { TeamSizeSettings } from "./planning-settings.ts";
import { workingDaysBetween } from "./working-week.ts";

// One end of a span: a whole month, such as a cycle's or Needed by's, or a day. A month counts from
// its first day as a start and to its last day as an end.
export type SpanEnd = { month: string } | { day: string };

export interface TeamSpan {
  start: SpanEnd;
  end: SpanEnd;
}

// A team size, with what it was worked out over, for its tip: the span's first and last days, and
// either its whole months or its working days, each worth the hours given after focus.
export type TeamSize = {
  people: number;
  first: string;
  last: string;
  hoursEach: number;
  bufferPercent: number;
} & ({ months: number } | { workingDays: number });

// Team sizes are shown to one decimal.
const tenths = 10;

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
    people: Math.round((needed / (units * count.hoursEach)) * tenths) / tenths,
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
