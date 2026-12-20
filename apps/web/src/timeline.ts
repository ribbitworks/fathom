// SPDX-License-Identifier: Apache-2.0

// Where things fall on a timeline, by days from its first day: the whole months it covers, today,
// release streams' cycles and releases, how its axis is cut and named at each scale, and its
// quarters.

import {
  addDays,
  addMonths,
  monthOf,
  type ReleaseStream,
  parseDay,
  daysBetween,
  weekdays,
  weeksWithin,
} from "@fathom/shared";
import type { MouseEvent, ReactNode } from "react";
import { characterWidth, textWidth, type Weight } from "./text-width.ts";
import {
  lastCycleEnd,
  placingFields,
  releaseCycles,
  releaseDate,
} from "./releases.ts";

interface Span {
  // Days from the timeline's first day to the span's first, and how many days it covers.
  at: number;
  days: number;
}

// The first and last days a timeline must show.
export interface DayRange {
  first: string;
  last: string;
}

// The range from the first day to the last, or undefined without both.
export const dayRange = (
  first: string | undefined,
  last: string | undefined,
): DayRange | undefined =>
  first === undefined || last === undefined ? undefined : { first, last };

export interface TimelineFrame {
  // The timeline's first day, the first of a month, and how many days it covers.
  from: string;
  days: number;
  // Days from the timeline's first day to the start of today.
  today: number;
}

const monthStart = (day: string) => `${monthOf(day)}-01`;

export const earliest = (days: readonly string[]) =>
  days.reduce((a, b) => (a < b ? a : b));
export const latest = (days: readonly string[]) =>
  days.reduce((a, b) => (a > b ? a : b));

// The days a timeline spans: those of what it draws, or, while it draws nothing, the days given, so
// a view showing nothing keeps the timeline in its place.
export function spannedRanges(
  drawn: readonly (DayRange | undefined)[],
  whileEmpty: DayRange | undefined,
): DayRange[] {
  const ranges = drawn.filter((range) => range !== undefined);
  return ranges.length > 0 || whileEmpty === undefined ? ranges : [whileEmpty];
}

// The whole months that hold every range given and today, so the today line and Today always show,
// or undefined when no range is given.
export function timelineFrame(
  ranges: readonly DayRange[],
  today: string,
): TimelineFrame | undefined {
  if (ranges.length === 0) return undefined;
  const from = monthStart(
    earliest([today, ...ranges.map(({ first }) => first)]),
  );
  const to = addMonths(
    monthStart(latest([today, ...ranges.map(({ last }) => last)])),
    1,
  );
  return { from, days: daysBetween(from, to), today: daysBetween(from, today) };
}

export type ReleaseSpan = Span & {
  release: ReleaseStream["releases"][number];
  cycleWords: string;
  shipsOn: string;
  // Days from the timeline's first day to the end of the day the release ships.
  shipsAt: number;
};

export interface ReleaseLayerRow {
  stream: ReleaseStream;
  cycles: (Span & ReleaseStream["cycles"][number])[];
  // For a stream that ends, its last day, and the days from the timeline's first day to its end.
  end: { day: string; at: number } | undefined;
  releases: ReleaseSpan[];
  // Beside live, each release a draft moves as it is live, in its old place.
  live: ReleaseSpan[];
}

// The streams a timeline's release layer shows: those with cycles, of the streams its table shows.
const layerStreams = (streams: readonly ReleaseStream[]) =>
  streams.filter((stream) => stream.cycles.length > 0);

// From the first day of the release layer's first cycle to the last of its last, or undefined
// when it shows no stream.
export function releaseLayerRange(
  streams: readonly ReleaseStream[],
): DayRange | undefined {
  const cycles = layerStreams(streams).flatMap((stream) => stream.cycles);
  if (cycles.length === 0) return undefined;
  return {
    first: earliest(cycles.map(({ startsOn }) => startsOn)),
    last: latest(cycles.map(({ endsOn }) => endsOn)),
  };
}

// Where a release falls on a timeline starting on the day given, or undefined when its cycles are
// not among the stream's.
function releaseSpan(
  stream: ReleaseStream,
  release: ReleaseStream["releases"][number],
  from: string,
): ReleaseSpan | undefined {
  const end = lastCycleEnd(stream, release.lastCycle);
  const shipsOn = releaseDate(stream, release);
  if (end === undefined || shipsOn === undefined) return undefined;
  return {
    release,
    cycleWords: releaseCycles(stream, release),
    shipsOn,
    at: daysBetween(from, release.firstCycle),
    days: daysBetween(release.firstCycle, addDays(end, 1)),
    shipsAt: daysBetween(from, addDays(shipsOn, 1)),
  };
}

const spansOf = (
  stream: ReleaseStream,
  releases: readonly ReleaseStream["releases"][number][],
  from: string,
) => releases.flatMap((release) => releaseSpan(stream, release, from) ?? []);

// Where each stream's cycles and releases fall on a timeline starting on the day given, as the
// Draft view shows them, with, beside live, the streams as they are live, whose releases a draft
// moves are drawn in their old places too.
export function releaseLayer(
  streams: readonly ReleaseStream[],
  from: string,
  live?: readonly ReleaseStream[],
): ReleaseLayerRow[] {
  return layerStreams(streams).map((stream) => {
    const liveStream = live?.find(({ id }) => id === stream.id);
    const moved = stream.releases.filter(
      ({ draft }) =>
        draft?.action === "changed" &&
        draft.changed.some((field) => placingFields.includes(field)),
    );
    return {
      stream,
      cycles: stream.cycles.map((cycle) => ({
        ...cycle,
        at: daysBetween(from, cycle.startsOn),
        days: daysBetween(cycle.startsOn, addDays(cycle.endsOn, 1)),
      })),
      end:
        stream.endsOn === null
          ? undefined
          : {
              day: stream.endsOn,
              at: daysBetween(from, addDays(stream.endsOn, 1)),
            },
      releases: spansOf(stream, stream.releases, from),
      live:
        liveStream === undefined
          ? []
          : spansOf(
              liveStream,
              liveStream.releases.filter(({ id }) =>
                moved.some((release) => release.id === id),
              ),
              from,
            ),
    };
  });
}

// How finely the axis is cut, named by its ticks, each under the next larger period: half years
// under years, quarters under half years, months under quarters, then weeks and days under months.
// Past half years, the years are named alone, every year or every few, over unnamed lines.
export type AxisScale =
  YearsScale | "halves" | "quarters" | "months" | "weeks" | "days";

type YearsScale = "years" | "two years" | "five years" | "decades";

// How many years apart a scale names the years, or undefined for a scale naming finer periods.
function yearsNamed(scale: AxisScale): number | undefined {
  switch (scale) {
    case "years":
      return 1;
    case "two years":
      return 2;
    case "five years":
      return 5;
    case "decades":
      return 10;
    case "halves":
    case "quarters":
    case "months":
    case "weeks":
    case "days":
      return undefined;
  }
}

// The room a label's frame takes beside its words: an axis tick's 4px of padding each side and 1px
// border, and a cycle block's 6px each side and 3px border, the widest of the blocks named inside.
export const labelPadding = { axis: 2 * 4 + 1, block: 2 * 6 + 3 } as const;

// How wide a label is at the extra-small size, as drawn at its weight, with its frame.
export const labelWidth = (
  label: string,
  padding: number,
  weight: Weight = 400,
): number => textWidth(label, weight) + padding;

// About how wide some characters are, such as the room a mark takes before a name.
export const charactersWidth = (characters: number): number =>
  characters * characterWidth;

// Each scale finer than decades, with its widest name and the shortest period it names in days.
const scaleNeeds: readonly [AxisScale, string, number][] = [
  ["days", "Wed 30", 1],
  ["weeks", "30", 7],
  ["months", "Sep", 28],
  ["quarters", "Q1 27", 90],
  ["halves", "Jan", 181],
  ["years", "2000", 365],
  ["two years", "2000", 2 * 365],
  ["five years", "2000", 5 * 365],
];

// The finest scale whose names all fit the pixels a day takes.
export const axisScale = (dayWidth: number): AxisScale =>
  scaleNeeds.find(
    ([, label, days]) =>
      dayWidth * days >= labelWidth(label, labelPadding.axis),
  )?.[0] ?? "decades";

export interface Tick extends Span {
  day: string;
  label: string;
  // A shorter label, for when the label does not fit.
  short?: string;
}

const monthName = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});

const weekdayName = new Intl.DateTimeFormat("en", {
  weekday: "short",
  timeZone: "UTC",
});

const monthWords = (day: string) => monthName.format(parseDay(day));
const dayNumber = (day: string) => String(Number(day.slice(8)));
const monthNumber = (day: string) => Number(day.slice(5, 7));

const nextDay = (day: string) => addDays(day, 1);

// The first month of the period of some months, counted from January, that a day falls in.
const periodStart = (months: number, day: string) =>
  `${day.slice(0, 4)}-${String(
    Math.floor((monthNumber(day) - 1) / months) * months + 1,
  ).padStart(2, "0")}-01`;

const nextPeriod = (months: number) => (day: string) =>
  addMonths(periodStart(months, day), months);

// The first day of the next period of some years, counted from year 0, such as 2030 for 2025 to 2029.
const nextYears = (years: number) => (day: string) =>
  `${String((Math.floor(Number(day.slice(0, 4)) / years) + 1) * years).padStart(4, "0")}-01-01`;

// A period of some months in words, such as "Jan to Jun 2027", or "Jan to Jun 27" under its year.
const periodWords =
  (months: number, shortYear = false) =>
  (day: string) => {
    const start = periodStart(months, day);
    const year = shortYear ? day.slice(2, 4) : day.slice(0, 4);
    return `${monthWords(start)} to ${monthWords(addMonths(start, months - 1))} ${year}`;
  };

// The timeline cut into periods, each ending where the next begins, labelled by the day it starts.
function ticks(
  { from, days }: TimelineFrame,
  next: (day: string) => string,
  label: (day: string) => string,
): Tick[] {
  const to = addDays(from, days);
  const cut: Tick[] = [];
  for (let day = from; day < to; day = next(day)) {
    const end = next(day) < to ? next(day) : to;
    cut.push({
      day,
      label: label(day),
      at: daysBetween(from, day),
      days: daysBetween(day, end),
    });
  }
  return cut;
}

// The quarter a day is in, such as Q1.
export const quarterOf = (day: string): string =>
  `Q${String(Math.ceil(monthNumber(day) / 3))}`;

// The quarter a day is in with its year, such as Q1 2027, or Q1 27 with the year short.
export const quarterName = (day: string, shortYear = false): string =>
  `${quarterOf(day)} ${shortYear ? day.slice(2, 4) : day.slice(0, 4)}`;

// The timeline cut into quarters, such as Q1 2027, or Q1 27 with the year short, each with the
// quarter alone as its shorter label.
function quarterTicks(
  frame: TimelineFrame,
  shortYear: boolean,
): (Tick & { short: string })[] {
  return ticks(frame, nextPeriod(3), (day) => quarterName(day, shortYear)).map(
    (tick) => ({ ...tick, short: quarterOf(tick.day) }),
  );
}

// The quarters across the whole timeline, such as Q1 2027, the first and last cut short by its
// ends.
export const timelineQuarters = (
  frame: TimelineFrame,
): (Tick & { short: string })[] => quarterTicks(frame, false);

// The timeline's axis at a scale: the periods the view is cut into, under the larger periods they
// fall in, such as the quarters Q1 27 and Q2 27 under "Jan to Jun 2027". A period cut short by
// the timeline's start is still named, except a week, named by the day it starts on. A month's
// first week names its month too, when every first week's name fits the pixels a day takes.
export function timelineAxis(
  frame: TimelineFrame,
  scale: AxisScale,
  dayWidth: number,
): { above: Tick[]; ticks: Tick[] } {
  const cut = (next: (day: string) => string, label: (day: string) => string) =>
    ticks(frame, next, label);
  const months = (withYear: boolean) =>
    cut(
      (day) => addMonths(day, 1),
      (day) =>
        withYear ? `${monthWords(day)} ${day.slice(0, 4)}` : monthWords(day),
    );
  const quarters = (shortYear: boolean) => quarterTicks(frame, shortYear);
  const years = yearsNamed(scale);
  if (years !== undefined) {
    return {
      above: cut(nextYears(years), (day) => day.slice(0, 4)),
      ticks: cut(nextPeriod(years === 1 ? 6 : 12), () => ""),
    };
  }
  if (scale === "halves") {
    // Half years named with the year's last two digits, or by their first months when that is
    // too long.
    return {
      above: cut(nextPeriod(12), (day) => day.slice(0, 4)),
      ticks: cut(nextPeriod(6), periodWords(6, true)).map((tick) => ({
        ...tick,
        short: monthWords(periodStart(6, tick.day)),
      })),
    };
  }
  if (scale === "quarters") {
    // Half years in full, or by their first months and years, such as Jan 2027, when too long.
    const halves = cut(nextPeriod(6), periodWords(6)).map((tick) => ({
      ...tick,
      short: `${monthWords(periodStart(6, tick.day))} ${tick.day.slice(0, 4)}`,
    }));
    return { above: halves, ticks: quarters(true) };
  }
  if (scale === "months")
    return { above: quarters(false), ticks: months(false) };
  if (scale === "weeks") {
    const weeks = weeksWithin(
      frame.from,
      addDays(frame.from, frame.days),
      weekdays.monday,
    );
    const monthWeek = (day: string) => `${monthWords(day)} ${dayNumber(day)}`;
    const firsts = new Set(
      weeks
        .filter(({ from, weekStart }) => from === weekStart)
        .map(({ from }) => from)
        .filter((day) => Number(dayNumber(day)) <= 7),
    );
    const monthsNamed = [...firsts].every((day) =>
      fits(monthWeek(day), 7 * dayWidth, labelPadding.axis),
    );
    return {
      above: months(true),
      ticks: weeks.map(({ from: day, weekStart, days }) => ({
        day,
        label:
          day !== weekStart
            ? ""
            : monthsNamed && firsts.has(day)
              ? monthWeek(day)
              : dayNumber(day),
        short: dayNumber(day),
        at: daysBetween(frame.from, day),
        days,
      })),
    };
  }
  return {
    above: months(true),
    ticks: cut(
      nextDay,
      (day) => `${weekdayName.format(parseDay(day))} ${dayNumber(day)}`,
    ),
  };
}

// A name too long for its cycle, release or period is left out rather than cut short, as hovering
// shows it.
export const fits = (
  label: string,
  width: number,
  padding: number = labelPadding.block,
  weight: Weight = 400,
): boolean => width >= labelWidth(label, padding, weight);

export interface Px {
  (days: number): string;
  of: (days: number) => number;
  // The pixels a day takes, unrounded.
  day: number;
}

// Rounded, since days at a fraction of a pixel each leave errors such as 62.99999999999999px.
export function pxAt(dayWidth: number): Px {
  const of = (days: number) => Math.round(days * dayWidth * 100) / 100;
  return Object.assign((days: number) => `${String(of(days))}px`, {
    of,
    day: dayWidth,
  });
}

// Where each key moves focus along a row of items, such as a strip's periods or a lane's diamonds,
// from the one focused and the last one's place, staying at either end.
export const stepKeys = new Map<
  string,
  (focused: number, last: number) => number
>([
  ["ArrowLeft", (focused) => Math.max(0, focused - 1)],
  ["ArrowRight", (focused, last) => Math.min(last, focused + 1)],
  ["Home", () => 0],
  ["End", (_, last) => last],
]);

// The keys that move focus among a timeline's marks.
export const moveKeys = new Set([...stepKeys.keys(), "ArrowUp", "ArrowDown"]);

// Where a key moves focus from a mark, given each lane's marks and where each is across the timeline:
// Left and Right to the one before or after on its lane, Home and End to its lane's first or last,
// and Up and Down to the nearest across on the next lane with any; none where it stays.
export function markMove<Mark>(
  lanes: readonly (readonly Mark[])[],
  from: Mark,
  key: string,
  across: (mark: Mark) => number,
): Mark | undefined {
  const lane = lanes.findIndex((marks) => marks.includes(from));
  const marks = lanes.find((each) => each.includes(from));
  if (marks === undefined) return undefined;
  const nearest = (x: number, among: readonly Mark[]) =>
    among
      .map((mark) => ({ mark, away: Math.abs(across(mark) - x) }))
      .reduce((least, each) => (each.away < least.away ? each : least)).mark;
  const step = stepKeys.get(key);
  if (step !== undefined) {
    const inOrder = marks
      .map((mark) => ({ mark, x: across(mark) }))
      .toSorted((one, other) => one.x - other.x)
      .map(({ mark }) => mark);
    const at = inOrder.indexOf(from);
    const to = step(at, inOrder.length - 1);
    return to === at ? undefined : inOrder.at(to);
  }
  if (key !== "ArrowUp" && key !== "ArrowDown") return undefined;
  const next =
    key === "ArrowUp"
      ? lanes.slice(0, lane).findLast((each) => each.length > 0)
      : lanes.slice(lane + 1).find((each) => each.length > 0);
  return next === undefined ? undefined : nearest(across(from), next);
}

// A row a view puts on a timeline: its label, kept in view while the tracks scroll, and its lanes,
// drawn at the pixels a day takes, from the timeline's first day.
export interface TimelineRow {
  id: string;
  // Its name in words, which a row stands as until it nears the view.
  name: string;
  label: ReactNode;
  // Given the pixels of its days, the timeline's first day and how many days it covers.
  lanes: (px: Px, from: string, days: number) => ReactNode;
  // A right-click anywhere on the row, for a row with a menu.
  onContextMenu?: ((event: MouseEvent) => void) | undefined;
}
