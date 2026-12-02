// SPDX-License-Identifier: Apache-2.0

// A table's timeline of dates: which tables offer one, each row's span across its dates with a mark
// for each, named by its column, the days every row covers, names that would crowd each other on a
// lane, and what an empty timeline says. Which rows are on it, and their colours, are kept in the
// view, as `timeline-rows.ts` in the shared package sets out.

import { emptyTableWords } from "./empty-table.tsx";
import {
  type DayRange,
  dayRange,
  earliest,
  labelPadding,
  labelWidth,
  latest,
} from "./timeline.ts";
import type { Kind } from "./table-view.ts";

// Whether a table offers a timeline: it has a Date column the reader sees.
export const offersTimeline = (columns: readonly { kind: Kind }[]) =>
  columns.some(({ kind }) => kind === "date");

// A date of a row, named by its column, empty where the row has none.
export interface RowDate {
  key: string;
  name: string;
  day: string;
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

// The height of a line of names over a lane, and the room under the diamonds.
const nameLine = 16;
const lanePadding = 8;
// A name starts a little before its diamond's middle, as a release's name sits on its bar.
const nameInset = 5;

// Where a lane's names go, given the middle of each date's day in pixels: each a little before its
// diamond, on the line placeNames gives it, the lower line at the bottom, with the diamonds at the
// lane's foot under every line; a name with no line is left to its diamond's tip. A lane with no
// dates keeps the lane's own height.
export function laneLayout(
  dates: readonly RowDate[],
  middleOf: (day: string) => number,
): {
  foot: number;
  height: number | undefined;
  names: {
    key: string;
    name: string;
    left: number;
    top: number;
    lifted: boolean;
  }[];
} {
  const named = dates.map(({ key, name, day }) => ({
    key,
    name,
    x: middleOf(day) - nameInset,
  }));
  const placed = placeNames(named);
  const lines = placed.some(({ line }) => line === 1) ? 2 : 1;
  const foot = lines * nameLine + lanePadding;
  const at = new Map(named.map((name) => [name.key, name]));
  return {
    foot,
    height: dates.length === 0 ? undefined : foot + lanePadding,
    names: placed.flatMap(({ key, line }) => {
      const name = at.get(key);
      return line === undefined || name === undefined
        ? []
        : [
            {
              key,
              name: name.name,
              left: name.x,
              top: (lines - 1 - line) * nameLine,
              lifted: line === 1,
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
