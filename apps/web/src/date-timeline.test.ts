// SPDX-License-Identifier: Apache-2.0

// Unit tests for a table's timeline: which tables offer it, each row's marks and lanes, names crowding
// each other, a lane's layout, and what an empty one says.

import { describe, expect, it } from "vitest";
import {
  diamondReach,
  emptyTimelineWords,
  type LaneName,
  laneLayout,
  lanesInOrder,
  liveReach,
  markLanes,
  marksRange,
  nameRoom,
  offersTimeline,
  placeNames,
  type RowMark,
  rowMarks,
  type RowSpot,
} from "./date-timeline.ts";
import { textWidth } from "./text-width.ts";
import { labelPadding, labelWidth } from "./timeline.ts";

const day = (key: string, name: string, on: string): RowSpot => ({
  key,
  name,
  first: on,
  last: on,
  words: on,
});

const cycle = (
  key: string,
  name: string,
  band: string,
  first: string,
  last: string,
): RowSpot => ({ key, name, first, last, words: band, band, named: true });

const spring = ["27.2", "2027-04-01", "2027-06-30"] as const;
const summer = ["27.3", "2027-07-01", "2027-09-30"] as const;
// Another schedule's cycle, over some of the same days.
const patch = ["P9", "2027-06-15", "2027-07-14"] as const;

describe("which tables offer a timeline", () => {
  it("is one with a column whose values are marks on it, not another column", () => {
    expect(offersTimeline([{ kind: "text" }, { kind: "date" }])).toBe(true);
    expect(offersTimeline([{ kind: "text" }, { kind: "month" }])).toBe(true);
    expect(offersTimeline([{ kind: "choice", spots: () => [] }])).toBe(true);
    expect(offersTimeline([{ kind: "text" }, { kind: "number" }])).toBe(false);
    expect(offersTimeline([])).toBe(false);
  });
});

describe("a row's marks", () => {
  it("are a diamond for each day and a band for each cycle, in the columns' order", () => {
    expect(
      rowMarks([
        cycle("target", "Target cycle", ...summer),
        cycle("start", "Start cycle", ...spring),
        day("neededBy", "Needed by", "2027-02-28"),
      ]),
    ).toEqual([
      {
        key: "27.3",
        first: "2027-07-01",
        last: "2027-09-30",
        band: true,
        names: [{ key: "target", name: "Target cycle" }],
        tips: ["Target cycle: 27.3"],
      },
      expect.objectContaining({ key: "27.2", band: true }),
      {
        key: "2027-02-28",
        first: "2027-02-28",
        last: "2027-02-28",
        band: false,
        names: [{ key: "neededBy", name: "Needed by" }],
        tips: ["Needed by, 2027-02-28"],
      },
    ]);
  });

  it("are one for columns holding the same cycle, or the same day, with each named and in the tip", () => {
    const marks = rowMarks([
      cycle("target", "Target cycle", ...spring),
      cycle("start", "Start cycle", ...spring),
      day("release", "Release", "2027-06-30"),
      day("neededBy", "Needed by", "2027-06-30"),
    ]);
    expect(marks.map(({ names }) => names.map(({ name }) => name))).toEqual([
      ["Target cycle", "Start cycle"],
      ["Release", "Needed by"],
    ]);
    expect(marks.map(({ tips }) => tips)).toEqual([
      ["Target cycle: 27.2", "Start cycle: 27.2"],
      ["Release, 2027-06-30", "Needed by, 2027-06-30"],
    ]);
  });

  it("name a column once where it holds several records' days, with each in the tip", () => {
    const launch = {
      ...day("launch", "Launch", "2027-06-30"),
      named: true,
    } as const;
    const [mark] = rowMarks([
      { ...launch, words: "Harbor 3" },
      { ...launch, words: "Harbor 4" },
      { ...launch, words: "Harbor 4" },
    ]);
    expect(mark?.names).toEqual([{ key: "launch", name: "Launch" }]);
    expect(mark?.tips).toEqual(["Launch: Harbor 3", "Launch: Harbor 4"]);
  });

  it("are two for cycles of two schedules over the same days", () => {
    expect(
      rowMarks([
        cycle("a", "Target cycle", "one", "2027-04-01", "2027-06-30"),
        cycle("b", "Start cycle", "two", "2027-04-01", "2027-06-30"),
      ]),
    ).toHaveLength(2);
  });

  it("cover the days from the first to the last, and none without any", () => {
    expect(
      marksRange(
        rowMarks([
          day("neededBy", "Needed by", "2027-05-31"),
          cycle("target", "Target cycle", ...spring),
        ]),
      ),
    ).toEqual({ first: "2027-04-01", last: "2027-06-30" });
    expect(marksRange([])).toBeUndefined();
  });

  it("put rows with none last, the rest as they came", () => {
    const ranges = new Map([
      ["b", { first: "2027-02-01", last: "2027-02-01" }],
      ["c", { first: "2026-01-01", last: "2026-01-01" }],
    ]);
    expect(lanesInOrder(["a", "b", "c"], (row) => ranges.get(row))).toEqual([
      "b",
      "c",
      "a",
    ]);
  });
});

describe("a row's lanes", () => {
  const lanesOf = (spots: RowSpot[]) =>
    markLanes(rowMarks(spots)).map((lane) => lane.map(({ key }) => key));

  it("are one, by day, for cycles of one schedule and any days", () => {
    expect(
      lanesOf([
        cycle("target", "Target cycle", ...summer),
        cycle("start", "Start cycle", ...spring),
        day("neededBy", "Needed by", "2027-05-31"),
      ]),
    ).toEqual([["27.2", "2027-05-31", "27.3"]]);
  });

  it("put a cycle that overlaps another on the next lane with room, every day staying on the first", () => {
    expect(
      lanesOf([
        cycle("target", "Target cycle", ...spring),
        cycle("lookup", "Patch cycle", ...patch),
        cycle("later", "Later cycle", ...summer),
        day("neededBy", "Needed by", "2027-07-10"),
      ]),
    ).toEqual([["27.2", "27.3", "2027-07-10"], ["P9"]]);
  });

  it("are one empty lane for a row with no marks", () => {
    expect(lanesOf([])).toEqual([[]]);
  });
});

describe("names crowding each other on a lane", () => {
  const named = (name: string, x: number): LaneName => ({ key: name, name, x });
  const width = (name: string) => labelWidth(name, labelPadding.block, 500);
  const linesOf = (...marks: LaneName[][]) =>
    placeNames(marks).map((names) =>
      names.map(({ line, over }) => (over ? `${String(line)} over` : line)),
    );

  it("goes up a line where a name would touch the one before, and is left out with both lines full", () => {
    expect(
      linesOf(
        [named("Start", 0)],
        [named("Review", 10)],
        [named("Launch", 20)],
        [named("End", 10 + width("Review"))],
      ),
    ).toEqual([[0], [1], [undefined], [0]]);
  });

  it("keeps a name on the first line where it starts just as the one before ends", () => {
    expect(
      linesOf([named("Start", 0)], [named("End", width("Start"))]),
    ).toEqual([[0], [0]]);
  });

  it("stacks a mark's two names, the first column's above, leaving a third to the tip", () => {
    expect(
      linesOf([
        named("Target cycle", 0),
        named("Start cycle", 0),
        named("Launch cycle", 0),
      ]),
    ).toEqual([["1 over", 0, undefined]]);
  });

  it("names only a mark's first column where one line has room, and none where neither has", () => {
    expect(
      linesOf(
        [named("Start", 0)],
        [named("Target cycle", 10), named("Start cycle", 10)],
        [named("Release", 20), named("Needed by", 20)],
      ),
    ).toEqual([[0], [1, undefined], [undefined, undefined]]);
  });
});

describe("a lane's layout", () => {
  const [start, end] = rowMarks([
    day("start", "Start", "2027-01-04"),
    day("end", "End date", "2027-06-30"),
  ]) as [RowMark, RowMark];
  // Ten pixels to a day from the first day given.
  const tenPerDay = (from: string) => (on: string, through: number) =>
    ((Date.parse(on) - Date.parse(from)) / 86_400_000 + through) * 10;
  const wide = 3000;

  it("puts each diamond in the middle of its day with its name a little before, and joins them with a line", () => {
    const layout = laneLayout([start, end], tenPerDay("2027-01-01"), wide);
    expect(layout).toEqual({
      lines: 1,
      line: { left: 35, right: 1805 },
      marks: [
        { ...start, left: 35, right: 35, follows: false },
        { ...end, left: 1805, right: 1805, follows: false },
      ],
      names: [
        {
          key: "2027-01-04 start",
          name: "Start",
          left: 30,
          line: 0,
          lifted: false,
          leader: 5,
        },
        {
          key: "2027-06-30 end",
          name: "End date",
          left: 1800,
          line: 0,
          lifted: false,
          leader: 5,
        },
      ],
    });
  });

  it("covers a band's whole days with its name at its start, parted from the band it follows", () => {
    const layout = laneLayout(
      rowMarks([
        cycle("start", "Start cycle", ...spring),
        cycle("target", "Target cycle", ...summer),
      ]),
      tenPerDay("2027-04-01"),
      wide,
    );
    expect(
      layout.marks.map(({ left, right, follows }) => [left, right, follows]),
    ).toEqual([
      [0, 910, false],
      [910, 1830, true],
    ]);
    expect(layout.line).toEqual({ left: 0, right: 1830 });
    expect(layout.names.map(({ name, left }) => [name, left])).toEqual([
      ["Start cycle", 0],
      ["Target cycle", 910],
    ]);
  });

  it("draws no line for one diamond alone", () => {
    expect(
      laneLayout([start], tenPerDay("2027-01-01"), wide).line,
    ).toBeUndefined();
  });

  it("puts a lifted name on the top line with a line down to its mark, and none for a name over its own mark's", () => {
    const crowded = laneLayout(
      [start, { ...end, first: "2027-01-05", last: "2027-01-05" }],
      tenPerDay("2027-01-01"),
      wide,
    );
    expect(crowded.lines).toBe(2);
    expect(
      crowded.names.map(({ name, line, lifted }) => [name, line, lifted]),
    ).toEqual([
      ["Start", 1, false],
      ["End date", 0, true],
    ]);

    const shared = laneLayout(
      rowMarks([
        cycle("target", "Target cycle", ...spring),
        cycle("start", "Start cycle", ...spring),
      ]),
      tenPerDay("2027-04-01"),
      wide,
    );
    expect(
      shared.names.map(({ name, line, lifted }) => [name, line, lifted]),
    ).toEqual([
      ["Target cycle", 0, false],
      ["Start cycle", 1, false],
    ]);
  });

  it("keeps diamonds and names inside the track at either end", () => {
    const layout = laneLayout(
      [start, end],
      (on) => (on === start.first ? 1 : 299),
      300,
    );
    expect(layout.marks.map(({ left }) => left)).toEqual([
      diamondReach,
      300 - diamondReach,
    ]);
    const endLeft = 300 - nameRoom - textWidth("End date", 500);
    expect(layout.names.map(({ left, leader }) => [left, leader])).toEqual([
      [3, diamondReach - 3],
      [endLeft, 300 - diamondReach - endLeft],
    ]);
  });

  it("keeps a Live lane's first diamond in far enough for Live's dot before it", () => {
    expect(
      laneLayout([start], () => 0, 300, liveReach).marks.map(
        ({ left }) => left,
      ),
    ).toEqual([liveReach]);
  });

  it("keeps a lane with no marks at the lane's own height", () => {
    expect(laneLayout([], () => 0, wide)).toEqual({
      lines: 1,
      line: undefined,
      marks: [],
      names: [],
    });
  });
});

describe("an empty timeline", () => {
  it("says no records of its table are on it yet, or none match while the view leaves records out", () => {
    expect(emptyTimelineWords("people", false)).toBe(
      "No people on the timeline yet",
    );
    expect(emptyTimelineWords("people", true)).toBe("No matching people");
  });
});
