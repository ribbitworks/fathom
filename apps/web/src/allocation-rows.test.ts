// SPDX-License-Identifier: Apache-2.0

// Tests for the side of a record an allocation row draws, and a line's percentage on it.

import { describe, expect, it } from "vitest";
import {
  type AllocationLine,
  type AllocationRow,
  employmentAhead,
  outsideWords,
  percentageOn,
  sideOf,
  warned,
} from "./allocation-rows.ts";
import { allocation, casey, draft, rowsOf } from "./test-allocation-months.ts";

describe("percentageOn", () => {
  const line = (fields: Partial<AllocationLine>) => ({
    percentage: 75,
    live: 50,
    ...fields,
  });

  it("gives a line as drafted on the drafted side, and as approved on the live side", () => {
    expect([
      percentageOn(line({ drafted: "changed" }), "drafted"),
      percentageOn(line({ drafted: "changed" }), "live"),
    ]).toEqual([75, 50]);
  });

  it("counts work a draft takes off as none drafted, and work a draft adds as none live", () => {
    expect([
      percentageOn(line({ live: 75, drafted: "removed" }), "drafted"),
      percentageOn(line({ live: null, drafted: "added" }), "live"),
    ]).toEqual([0, 0]);
  });
});

describe("the side a row draws", () => {
  it("draws a drafted row as drafted, and its Live row as live", () => {
    const row = casey(rowsOf([allocation({ draft: draft() })]));

    expect([sideOf(row), row.live && sideOf(row.live)]).toEqual([
      "drafted",
      "live",
    ]);
  });
});

describe("a month outside employment", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05"];
  const row = (outside: string[], expected?: string) => ({
    outside: new Set(outside),
    ...(expected === undefined ? {} : { expected }),
  });

  it("is Not started before the first month employed, and Left after the last", () => {
    const employed = row(["2027-01", "2027-05"]);
    expect(outsideWords(employed, months, "2027-01")).toEqual({
      words: "Not started",
      month: "2027-02",
    });
    expect(outsideWords(employed, months, "2027-05")).toEqual({
      words: "Left",
      month: "2027-04",
    });
    expect(outsideWords(employed, months, "2027-03")).toBeUndefined();
  });

  it("is Not started before a planned hire's expected month, with none employed in view", () => {
    expect(outsideWords(row(months, "2027-09"), months, "2027-02")).toEqual({
      words: "Not started",
      month: "2027-09",
    });
    expect(outsideWords(row(months), months, "2027-02")).toBeUndefined();
  });
});

describe("a start or end still to come", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04"];

  it("names the month someone starts, and their last month, from the current month", () => {
    const row = { outside: new Set(["2027-01", "2027-04"]) };
    expect(employmentAhead(row, months, "2027-01")).toEqual({
      starts: "2027-02",
      lastMonth: "2027-03",
    });
    expect(employmentAhead(row, months, "2027-04")).toEqual({});
  });

  it("names a planned hire's expected month with none employed in view", () => {
    expect(
      employmentAhead(
        { outside: new Set(months), expected: "2027-06" },
        months,
        "2027-01",
      ),
    ).toEqual({ starts: "2027-06" });
  });
});

describe("a row warned of", () => {
  const rowWith = (allocatedIn: string, outside: string[]) =>
    ({
      allocated: new Map([
        [allocatedIn, [{ workId: "w" }]],
        ["2027-03", []],
      ]),
      outside: new Set(outside),
    }) as unknown as AllocationRow;

  it("holds work in a month outside employment, not merely a month outside it", () => {
    expect(warned(rowWith("2027-02", ["2027-02"]))).toBe(true);
    expect(warned(rowWith("2027-01", ["2027-02", "2027-03"]))).toBe(false);
  });
});
