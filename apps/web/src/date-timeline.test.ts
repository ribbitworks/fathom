// SPDX-License-Identifier: Apache-2.0

// Unit tests for a table's timeline of dates: which tables offer it, each row's span and named
// marks, the days every row covers, names crowding each other, and what an empty one says.

import { describe, expect, it } from "vitest";
import {
  datesSpan,
  emptyTimelineWords,
  laneLayout,
  lanesInOrder,
  offersTimeline,
  placeNames,
  rangeOf,
} from "./date-timeline.ts";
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

  it("puts each name a little before its diamond's middle, on the top line while one line holds them all, and the diamonds at the foot", () => {
    expect(laneLayout([start, end], middleOf)).toEqual({
      foot: 24,
      height: 32,
      names: [
        { key: "start", name: "Start", left: 35, top: 0, lifted: false },
        { key: "end", name: "End date", left: 395, top: 0, lifted: false },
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
    );
    expect([layout.foot, layout.height]).toEqual([40, 48]);
    expect(layout.names).toEqual([
      { key: "a", name: "Signed", left: 35, top: 16, lifted: false },
      { key: "b", name: "Started", left: 35, top: 0, lifted: true },
    ]);
  });

  it("keeps a lane with no dates at the lane's own height", () => {
    expect(laneLayout([], middleOf)).toEqual({
      foot: 24,
      height: undefined,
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
