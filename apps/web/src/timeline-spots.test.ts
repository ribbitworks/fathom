// SPDX-License-Identifier: Apache-2.0

// Unit tests for where a column's values fall on its table's timeline.

import { describe, expect, it } from "vitest";
import type { TableColumn } from "./table-view.ts";
import { marksTimeline, sameSpots, spotsOf } from "./timeline-spots.ts";

const column = (
  kind: TableColumn<string>["kind"],
  value: string | null,
): TableColumn<string> => ({
  key: "c",
  label: "C",
  kind,
  choices: [],
  multiple: false,
  value: () => value,
});

describe("where a value falls", () => {
  it("is its day for a date, and a month's last day, named by the month", () => {
    expect(spotsOf(column("date", "2027-01-04"), "row")).toEqual([
      { first: "2027-01-04", last: "2027-01-04", words: "Jan 4, 2027" },
    ]);
    expect(spotsOf(column("month", "2027-02"), "row")).toEqual([
      { first: "2027-02-28", last: "2027-02-28", words: "Feb 2027" },
    ]);
  });

  it("is nowhere for an empty value, a month that isn't one, or a column of another kind", () => {
    expect(spotsOf(column("date", ""), "row")).toEqual([]);
    expect(spotsOf(column("date", null), "row")).toEqual([]);
    expect(spotsOf(column("month", "soon"), "row")).toEqual([]);
    expect(spotsOf(column("text", "2027-01-04"), "row")).toEqual([]);
  });

  it("is what the column itself says, where it does", () => {
    const own = { first: "2027-04-01", last: "2027-06-30", words: "27.2" };
    const spotted = { ...column("choice", "c2"), spots: () => [own] };
    expect(marksTimeline(spotted)).toBe(true);
    expect(spotsOf(spotted, "row")).toEqual([own]);
  });
});

describe("whether values fall in the same places", () => {
  const spring = {
    first: "2027-04-01",
    last: "2027-06-30",
    words: "27.2",
    band: "s:c2",
  };

  it("looks at their days and cycles, not their words", () => {
    expect(sameSpots([spring], [{ ...spring, words: "Renamed" }])).toBe(true);
    expect(sameSpots([spring], [{ ...spring, band: "s:c3" }])).toBe(false);
    expect(sameSpots([spring], [{ ...spring, first: "2027-04-02" }])).toBe(
      false,
    );
    expect(sameSpots([spring], [{ ...spring, last: "2027-07-01" }])).toBe(
      false,
    );
    expect(sameSpots([spring], [])).toBe(false);
  });
});
