// SPDX-License-Identifier: Apache-2.0

// A table's timeline: which tables offer one, each row's marks, lanes and names, and what an empty
// one says. `timeline-rows.ts` in the shared package keeps which rows are on it.

import { emptyTableWords } from "./empty-table.tsx";
import { textWidth } from "./text-width.ts";
import {
  type DayRange,
  earliest,
  labelPadding,
  labelWidth,
  latest,
} from "./timeline.ts";
import { type ColumnSpot, marksTimeline } from "./timeline-spots.ts";

// Whether a table offers a timeline: the reader sees a column whose values are marks on one.
export const offersTimeline = (
  columns: readonly Parameters<typeof marksTimeline>[0][],
) => columns.some(marksTimeline);

// One of a row's spots, under the name of the column holding it.
export interface RowSpot extends ColumnSpot {
  key: string;
  name: string;
}

// A mark on a row's lane: a diamond on a day or a band over a run of them, with the names of the
// columns it stands for, in the table's order, and what its tip says of each.
export interface RowMark {
  key: string;
  first: string;
  last: string;
  band: boolean;
  names: { key: string; name: string }[];
  tips: string[];
}

const tipOf = ({ name, named, words }: RowSpot) =>
  `${name}${named === true ? ":" : ","} ${words}`;

// A row's marks in its columns' order. Columns holding the same day, or the same band, share one.
export function rowMarks(spots: readonly RowSpot[]): RowMark[] {
  const marks = new Map<string, RowMark>();
  for (const spot of spots) {
    const { key, name, first, last, band } = spot;
    const place = band ?? first;
    const mark = marks.get(place) ?? {
      key: place,
      first,
      last,
      band: band !== undefined,
      names: [],
      tips: [],
    };
    marks.set(place, mark);
    if (!mark.names.some((named) => named.key === key)) {
      mark.names.push({ key, name });
    }
    const tip = tipOf(spot);
    if (!mark.tips.includes(tip)) mark.tips.push(tip);
  }
  return [...marks.values()];
}

// The days a row's marks cover, none without any.
export const marksRange = (
  marks: readonly Pick<RowMark, "first" | "last">[],
): DayRange | undefined =>
  marks.length === 0
    ? undefined
    : {
        first: earliest(marks.map(({ first }) => first)),
        last: latest(marks.map(({ last }) => last)),
      };

const overlap = (one: RowMark, other: RowMark) =>
  one.first <= other.last && other.first <= one.last;

// A row's marks in lanes, each by day: every diamond on the first, with each band that overlaps none
// there before it, and a band that does on the next lane with room.
export function markLanes(marks: readonly RowMark[]): RowMark[][] {
  const lanes: [RowMark[], ...RowMark[][]] = [[]];
  for (const mark of marks.filter(({ band }) => band)) {
    const free = lanes.find(
      (lane) => !lane.some((placed) => overlap(placed, mark)),
    );
    if (free === undefined) lanes.push([mark]);
    else free.push(mark);
  }
  lanes[0].push(...marks.filter(({ band }) => !band));
  return lanes.map((lane) =>
    lane.sort((a, b) => a.first.localeCompare(b.first)),
  );
}

// The rows with marks as they came, then those with none, each on an empty lane.
export const lanesInOrder = <Row>(
  rows: readonly Row[],
  rangeOfRow: (row: Row) => DayRange | undefined,
): Row[] => [
  ...rows.filter((row) => rangeOfRow(row) !== undefined),
  ...rows.filter((row) => rangeOfRow(row) === undefined),
];

// A name where it starts on its lane, in pixels.
export interface LaneName {
  key: string;
  name: string;
  x: number;
}

export interface PlacedName extends LaneName {
  line: 0 | 1 | undefined;
  // Whether it sits straight over another name of its own mark, so nothing need say whose it is.
  over: boolean;
}

// The line each mark's names go on, from left to right: the first, or, where one would touch the name
// before it there, the second, or none with both lines full, when its mark's tip names it. Two names
// of one mark take both lines, the first above; where only one line has room, the first takes it.
export function placeNames(
  marks: readonly (readonly LaneName[])[],
): PlacedName[][] {
  // Where the last name on each line ends.
  const ends = [-Infinity, -Infinity];
  const hasRoom = ({ x }: LaneName, line: 0 | 1) =>
    x >= (ends.at(line) as number);
  const place = (name: LaneName, line: 0 | 1, over = false): PlacedName => {
    // Drawn at medium weight, kept a block's room from the next.
    ends.splice(
      line,
      1,
      name.x + labelWidth(name.name, labelPadding.block, 500),
    );
    return { ...name, line, over };
  };
  const unplaced = (name: LaneName): PlacedName => ({
    ...name,
    line: undefined,
    over: false,
  });
  return marks.map((names) => {
    const pair = names.slice(0, 2);
    const paired =
      pair.length === 2 &&
      pair.every((name, at) => hasRoom(name, at === 0 ? 1 : 0));
    return names.map((name, at) => {
      if (paired && at < 2) return place(name, at === 0 ? 1 : 0, at === 0);
      if (at > 0) return unplaced(name);
      if (hasRoom(name, 0)) return place(name, 0);
      return hasRoom(name, 1) ? place(name, 1) : unplaced(name);
    });
  });
}

// A diamond sits in the middle of its day.
const dayMiddle = 0.5;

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

// A mark where it is drawn, in pixels: a diamond's left and right are both its middle.
export interface PlacedMark extends RowMark {
  left: number;
  right: number;
  // Whether another band ends where this one starts, which an edge then parts.
  follows: boolean;
}

// A lane's layout, in lines of names, which its drawing sizes by the text: each mark, kept inside the
// track; its names, starting a little before its diamond or at its band's start, kept inside the
// track too, on the lines placeNames gives them, counted from the top, with how far the mark is from a
// lifted name's start, which its line drops to; and the line joining the first mark to the last. A
// lane with no marks is as tall as one with a line of names, so every row of a table's timeline lines
// up.
export function laneLayout(
  marks: readonly RowMark[],
  // Where part of a day falls: its start at 0, its middle at a half and its end at 1.
  placeOf: (day: string, through: number) => number,
  width: number,
  // How far in the first diamond stays from the start: more on a Live lane, for Live's dot.
  start = diamondReach,
): {
  lines: 1 | 2;
  line: { left: number; right: number } | undefined;
  marks: PlacedMark[];
  names: {
    key: string;
    name: string;
    left: number;
    line: number;
    lifted: boolean;
    leader: number;
  }[];
} {
  const drawn = marks.map((mark): PlacedMark => {
    if (!mark.band) {
      const at = within(
        placeOf(mark.first, dayMiddle),
        start,
        width - diamondReach,
      );
      return { ...mark, left: at, right: at, follows: false };
    }
    const left = placeOf(mark.first, 0);
    return {
      ...mark,
      left,
      right: placeOf(mark.last, 1),
      follows: marks.some(
        ({ band, last }) => band && placeOf(last, 1) === left,
      ),
    };
  });
  const placed = placeNames(
    drawn.map(({ key, band, left, names }) =>
      names.map((named) => ({
        key: `${key} ${named.key}`,
        name: named.name,
        x: within(
          band ? left : left - nameInset,
          0,
          width - nameRoom - textWidth(named.name, 500),
        ),
      })),
    ),
  );
  const lines = placed.flat().some(({ line }) => line === 1) ? 2 : 1;
  const left = Math.min(...drawn.map((mark) => mark.left));
  const right = Math.max(...drawn.map((mark) => mark.right));
  return {
    lines,
    line: left < right ? { left, right } : undefined,
    marks: drawn,
    names: drawn.flatMap((mark, at) =>
      (placed.at(at) as PlacedName[]).flatMap(({ key, name, x, line, over }) =>
        line === undefined
          ? []
          : [
              {
                key,
                name,
                left: x,
                line: lines - 1 - line,
                lifted: line === 1 && !over,
                leader: mark.left - x,
              },
            ],
      ),
    ),
  };
}

// What an empty timeline says, by its table's noun: none on it yet, or none matching while the view
// leaves records out, as an empty table says.
export const emptyTimelineWords = (noun: string, leavesOut: boolean): string =>
  leavesOut
    ? emptyTableWords({ noun }, true)
    : `No ${noun} on the timeline yet`;
