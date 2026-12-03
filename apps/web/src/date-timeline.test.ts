// SPDX-License-Identifier: Apache-2.0

// Unit tests for a table's timeline of dates: which tables offer it, each row's span and named
// marks, the days every row covers, names crowding each other, and what an empty one says.

import { describe, expect, it } from "vitest";
import {
  datesSpan,
  emptyTimelineWords,
  diamondReach,
  laneLayout,
  nameRoom,
  lanesInOrder,
  liveReach,
  markMove,
  offersTimeline,
  placeNames,
  rangeOf,
} from "./date-timeline.ts";
import { textWidth } from "./text-width.ts";
import { labelPadding, labelWidth } from "./timeline.ts";

describe("which tables offer a timeline", () => {
  it("is one with a Date column the reader sees, not a month or other column", () => {
    expect(offersTimeline([{ kind: "text" }, { kind: "date" }])).toBe(true);
    expect(offersTimeline([{ kind: "text" }, { kind: "month" }])).toBe(false);
    expect(offersTimeline([])).toBe(false);
  });
});

describe("a row's span and marks", () => {
  it("runs from its earliest date to its latest, a mark for each date named by its column, by day", () => {
    expect(
      datesSpan([
        { key: "end", name: "End date", day: "2027-06-30" },
        { key: "start", name: "Start", day: "2027-01-04" },
        { key: "review", name: "Review", day: "" },
      ]),
    ).toEqual({
      range: { first: "2027-01-04", last: "2027-06-30" },
      marks: [
        { key: "start", name: "Start", day: "2027-01-04" },
        { key: "end", name: "End date", day: "2027-06-30" },
      ],
    });
  });

  it("is a single mark for one date, and an empty lane for none", () => {
    expect(
      datesSpan([{ key: "start", name: "Start", day: "2027-01-04" }]).range,
    ).toEqual({ first: "2027-01-04", last: "2027-01-04" });
    expect(datesSpan([{ key: "start", name: "Start", day: "" }])).toEqual({
      range: undefined,
      marks: [],
    });
  });

  it("puts rows with no dates last, the rest as they came", () => {
    const spans = new Map([
      ["a", datesSpan([])],
      ["b", datesSpan([{ key: "s", name: "Start", day: "2027-02-01" }])],
      ["c", datesSpan([{ key: "s", name: "Start", day: "2026-01-01" }])],
    ]);
    expect(
      lanesInOrder(["a", "b", "c"], (row) => spans.get(row) ?? datesSpan([])),
    ).toEqual(["b", "c", "a"]);
  });

  it("frames every row's dates together, leaving out rows with none", () => {
    expect(
      rangeOf([
        datesSpan([{ key: "s", name: "Start", day: "2027-02-01" }]),
        datesSpan([]),
        datesSpan([
          { key: "s", name: "Start", day: "2026-11-15" },
          { key: "e", name: "End", day: "2027-01-01" },
        ]),
      ]),
    ).toEqual({ first: "2026-11-15", last: "2027-02-01" });
    expect(rangeOf([datesSpan([])])).toBeUndefined();
  });
});

describe("names crowding each other on a lane", () => {
  const width = (name: string) => labelWidth(name, labelPadding.block);

  it("goes up a line where a name would touch the one before, and is left out with both lines full", () => {
    expect(
      placeNames([
        { key: "a", name: "Start", x: 0 },
        { key: "b", name: "Review", x: 10 },
        { key: "c", name: "Launch", x: 20 },
        { key: "d", name: "End", x: 10 + width("Review") },
      ]),
    ).toEqual([
      { key: "a", line: 0 },
      { key: "b", line: 1 },
      { key: "c", line: undefined },
      { key: "d", line: 0 },
    ]);
  });

  it("keeps a name on the first line where it starts just as the one before ends", () => {
    expect(
      placeNames([
        { key: "a", name: "Start", x: 0 },
        { key: "b", name: "End", x: width("Start") },
      ]),
    ).toEqual([
      { key: "a", line: 0 },
      { key: "b", line: 0 },
    ]);
  });

  it("keeps every name on the first line while none touch", () => {
    expect(
      placeNames([
        { key: "b", name: "End", x: 500 },
        { key: "a", name: "Start", x: 0 },
      ]),
    ).toEqual([
      { key: "a", line: 0 },
      { key: "b", line: 0 },
    ]);
  });
});

describe("a lane's layout", () => {
  const start = { key: "start", name: "Start", day: "2027-01-04" };
  const end = { key: "end", name: "End date", day: "2027-06-30" };
  const middleOf = (day: string) => (day === start.day ? 40 : 400);
  const wide = 1000;

  it("puts each name a little before its diamond's middle, on one line while it holds them all, and each diamond at its day", () => {
    expect(laneLayout([start, end], middleOf, wide)).toEqual({
      lines: 1,
      dated: true,
      diamonds: [
        { ...start, at: 40 },
        { ...end, at: 400 },
      ],
      names: [
        {
          key: "start",
          name: "Start",
          left: 35,
          line: 0,
          lifted: false,
          leader: 5,
        },
        {
          key: "end",
          name: "End date",
          left: 395,
          line: 0,
          lifted: false,
          leader: 5,
        },
      ],
    });
  });

  it("puts a lifted name on the top line and the rest a line lower, leaving out one with no line", () => {
    const sameDay = (key: string, name: string) => ({
      key,
      name,
      day: "2027-01-04",
    });
    const layout = laneLayout(
      [
        sameDay("a", "Signed"),
        sameDay("b", "Started"),
        sameDay("c", "Staffed"),
      ],
      () => 40,
      wide,
    );
    expect(layout.lines).toBe(2);
    expect(layout.names).toEqual([
      { key: "a", name: "Signed", left: 35, line: 1, lifted: false, leader: 5 },
      { key: "b", name: "Started", left: 35, line: 0, lifted: true, leader: 5 },
    ]);
  });

  it("keeps diamonds and names inside the track at either end, each lifted name's line dropping to its own diamond", () => {
    const layout = laneLayout(
      [start, end],
      (day) => (day === start.day ? 1 : 299),
      300,
    );
    expect(layout.diamonds).toEqual([
      { ...start, at: diamondReach },
      { ...end, at: 300 - diamondReach },
    ]);
    const endLeft = 300 - nameRoom - textWidth("End date", 500);
    expect(layout.names).toEqual([
      expect.objectContaining({
        key: "start",
        left: 3,
        leader: diamondReach - 3,
      }),
      expect.objectContaining({
        key: "end",
        left: endLeft,
        leader: 300 - diamondReach - endLeft,
      }),
    ]);
  });

  it("keeps a Live lane's first diamond in far enough for Live's dot before it", () => {
    expect(
      laneLayout([start], () => 0, 300, liveReach).diamonds.map(({ at }) => at),
    ).toEqual([liveReach]);
  });

  it("keeps a lane with no dates at the lane's own height", () => {
    expect(laneLayout([], middleOf, wide)).toEqual({
      lines: 1,
      dated: false,
      diamonds: [],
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

describe("moving among the diamonds by keys", () => {
  // Three lanes, each diamond named by where it is across: two diamonds, none, then three.
  const lanes = [[10, 200], [], [0, 190, 400]];
  const move = (from: number, key: string) =>
    markMove(lanes, from, key, (mark) => mark);

  it("moves along a lane with Left and Right, and to its ends with Home and End, staying put at an end", () => {
    expect([
      move(10, "ArrowRight"),
      move(200, "ArrowLeft"),
      move(0, "End"),
      move(400, "Home"),
    ]).toEqual([200, 10, 400, 0]);
    expect([
      move(200, "ArrowRight"),
      move(10, "ArrowLeft"),
      move(10, "Home"),
    ]).toEqual([undefined, undefined, undefined]);
  });

  it("moves to the nearest diamond across on the next lane with any, up or down", () => {
    expect([move(200, "ArrowDown"), move(0, "ArrowUp")]).toEqual([190, 10]);
    expect([move(10, "ArrowUp"), move(0, "ArrowDown")]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("leaves other keys, and a diamond on no lane, where they are", () => {
    expect([
      move(10, "Enter"),
      move(999, "ArrowRight"),
      move(999, "ArrowUp"),
    ]).toEqual([undefined, undefined, undefined]);
  });
});
