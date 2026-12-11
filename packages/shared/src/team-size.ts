// SPDX-License-Identifier: Apache-2.0

// A work's team size: the people its effort, with the buffer, needs over a span, counted in whole
// months when both ends are months and in working days otherwise; and the order a feature's start
// and target cycles must keep.

import { z } from "zod";
import type { Cycle } from "./cycles.ts";
import { lastDayOfMonth } from "./cycles.ts";
import { monthNumber } from "./days.ts";
import { allocationHours, effortNeeded } from "./forecast.ts";
import { hundredPercent, planningSettingsSchema } from "./planning-settings.ts";
import { workingDaysBetween } from "./working-week.ts";

// The settings a team size is worked out from, as approved, sent only to a reader who sees the
// planning settings.
export const teamSizeSettingsSchema = planningSettingsSchema.pick({
  hoursPerDay: true,
  daysPerMonth: true,
  focusPercent: true,
  bufferPercent: true,
  workingDays: true,
});

export type TeamSizeSettings = z.infer<typeof teamSizeSettingsSchema>;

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
    hoursEach: (settings.hoursPerDay * settings.focusPercent) / hundredPercent,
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
  start: Pick<Cycle, "months">,
  target: Pick<Cycle, "months">,
): TeamSpan | undefined {
  const first = start.months.at(0)?.month;
  const last = target.months.at(-1)?.month;
  return first === undefined || last === undefined
    ? undefined
    : { start: { month: first }, end: { month: last } };
}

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
