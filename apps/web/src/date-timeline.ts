// SPDX-License-Identifier: Apache-2.0

// A table's timeline of dates: which tables offer one, each row's span and named dates, and what an
// empty one says. `timeline-rows.ts` in the shared package keeps which rows are on it.

import { emptyTableWords } from "./empty-table.tsx";
import { textWidth } from "./text-width.ts";
import {
  type DayRange,
  dayRange,
  earliest,
  labelPadding,
  labelWidth,
  latest,
} from "./timeline.ts";
import type { Kind } from "./table-view.ts";

// Whether a column's values are marks on a timeline: a date, or a month, by its last day.
export const marksTimeline = (kind: Kind) =>
  kind === "date" || kind === "month";

// Whether a table offers a timeline: it has a Date or Month column the reader sees.
export const offersTimeline = (columns: readonly { kind: Kind }[]) =>
  columns.some(({ kind }) => marksTimeline(kind));

// A date of a row, named by its column, empty where the row has none.
export interface RowDate {
  key: string;
  name: string;
  day: string;
  // The month a Month column holds, which names the date though it is drawn on the month's last day.
  month?: string;
}

// A row's span from its earliest date to its latest, none where it has no dates, and a mark for each
// date, by day.
export interface DatesSpan {
  range: DayRange | undefined;
  marks: RowDate[];
}

export function datesSpan(dates: readonly RowDate[]): DatesSpan {
  const marks = dates
    .filter(({ day }) => day !== "")
    .sort((a, b) => a.day.localeCompare(b.day));
  return { range: dayRange(marks.at(0)?.day, marks.at(-1)?.day), marks };
}

// The rows with dates as they came, then those with none, each on an empty lane.
export const lanesInOrder = <Row>(
  rows: readonly Row[],
  spanOf: (row: Row) => DatesSpan,
): Row[] => [
  ...rows.filter((row) => spanOf(row).range !== undefined),
  ...rows.filter((row) => spanOf(row).range === undefined),
];

// The days every row's dates fall on, together, which the timeline frames in whole months.
export function rangeOf(spans: readonly DatesSpan[]): DayRange | undefined {
  const ranges = spans.flatMap(({ range }) =>
    range === undefined ? [] : [range],
  );
  if (ranges.length === 0) return undefined;
  return {
    first: earliest(ranges.map(({ first }) => first)),
    last: latest(ranges.map(({ last }) => last)),
  };
}

// A mark's name where it starts on its lane, in pixels.
export interface LaneName {
  key: string;
  name: string;
  x: number;
}

// The line each name goes on, from left to right: the first, or, where it would touch the name
// before it there, the second, or none with both lines full, when its mark's tip names it.
export function placeNames(
  names: readonly LaneName[],
): { key: string; line: 0 | 1 | undefined }[] {
  // Where the last name on each line ends.
  let first = -Infinity;
  let second = -Infinity;
  return [...names]
    .sort((a, b) => a.x - b.x)
    .map(({ key, name, x }) => {
      // Drawn at medium weight, kept a block's room from the next.
      const end = x + labelWidth(name, labelPadding.block, 500);
      if (x >= first) {
        first = end;
        return { key, line: 0 as const };
      }
      if (x >= second) {
        second = end;
        return { key, line: 1 as const };
      }
      return { key, line: undefined };
    });
}

// A name starts a little before its diamond's middle, as a release's name sits on its bar.
const nameInset = 5;
// Half a diamond's width, turned a quarter, which stays inside the track at either end, and the room
// a name keeps from the track's end.
export const diamondReach = 8;
// The room a Live lane's first diamond keeps from the start for Live's dot before it, which sits
// 9 pixels before the diamond's middle and is 8 pixels wide.
export const liveReach = 9 + 8 + 1;
export const nameRoom = 4;

const within = (at: number, least: number, most: number) =>
  Math.max(least, Math.min(most, at));

// A lane's layout, in lines of names, which its drawing sizes by the text: each date's diamond, kept
// inside the track; each name a little before its diamond, kept inside the track too, on the line
// placeNames gives it, counted from the top, with how far its diamond is from its start, which a
// lifted name's line drops to; a name with no line is left to its diamond's tip. A lane with no dates
// is as tall as one with a line of names, so every row of a table's timeline lines up.
export function laneLayout(
  dates: readonly RowDate[],
  middleOf: (day: string) => number,
  width: number,
  // How far in the first diamond stays from the start: more on a Live lane, for Live's dot.
  start = diamondReach,
): {
  lines: 1 | 2;
  diamonds: (RowDate & { at: number })[];
  names: {
    key: string;
    name: string;
    left: number;
    line: number;
    lifted: boolean;
    leader: number;
  }[];
} {
  const diamonds = dates.map((date) => ({
    ...date,
    at: within(middleOf(date.day), start, width - diamondReach),
  }));
  const named = diamonds.map(({ key, name, at }) => ({
    key,
    name,
    at,
    x: within(at - nameInset, 0, width - nameRoom - textWidth(name, 500)),
  }));
  const placed = placeNames(named);
  const lines = placed.some(({ line }) => line === 1) ? 2 : 1;
  const byKey = new Map(named.map((name) => [name.key, name]));
  return {
    lines,
    diamonds,
    names: placed.flatMap(({ key, line }) => {
      const name = byKey.get(key);
      return line === undefined || name === undefined
        ? []
        : [
            {
              key,
              name: name.name,
              left: name.x,
              line: lines - 1 - line,
              lifted: line === 1,
              leader: name.at - name.x,
            },
          ];
    }),
  };
}

// What an empty timeline says, by its table's noun: none on it yet, or none matching while the view
// leaves records out, as an empty table says.
export const emptyTimelineWords = (noun: string, leavesOut: boolean): string =>
  leavesOut
    ? emptyTableWords({ noun }, true)
    : `No ${noun} on the timeline yet`;
