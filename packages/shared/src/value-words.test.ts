// SPDX-License-Identifier: Apache-2.0

// Unit tests for putting a day, a month, a cycle and an allocation's months in words.

import { describe, expect, it } from "vitest";
import { changedMonthsInWords, valueInWords } from "./value-words.ts";

const wording = {
  day: (day: string) => `day ${day}`,
  month: (month: string) => `month ${month}`,
};
const named = {
  ...wording,
  cycle: (day: string) => (day === "2027-04-01" ? "27.2" : undefined),
};

describe("a value in words", () => {
  it("words a day, and nothing that isn't one", () => {
    expect([
      valueInWords("day", "2027-03-01", wording),
      valueInWords("day", "2027-03", wording),
      valueInWords("day", "Harbor", wording),
    ]).toEqual(["day 2027-03-01", undefined, undefined]);
  });

  it("words a month, and nothing that isn't one", () => {
    expect([
      valueInWords("month", "2027-03", wording),
      valueInWords("month", "2027-03-01", wording),
    ]).toEqual(["month 2027-03", undefined]);
  });

  it("names a cycle, or reads it as the day it starts where its name isn't known", () => {
    expect([
      valueInWords("cycle", "2027-04-01", named),
      valueInWords("cycle", "2027-07-01", named),
      valueInWords("cycle", "2027-07-01", wording),
      valueInWords("cycle", "27.3", named),
    ]).toEqual(["27.2", "day 2027-07-01", "day 2027-07-01", undefined]);
  });
});

describe("an allocation's months in words", () => {
  it("names each month whose percentage in force changes, once, with both sides", () => {
    const was = { "2026-03": 100, "2026-12": 75 };
    const now = { "2026-03": 100, "2026-12": 50, "2027-06": null };
    expect(changedMonthsInWords(was, now, wording)).toEqual([
      { month: "month 2026-12", before: "75%", after: "50%" },
      { month: "month 2027-06", before: "75%", after: "0%" },
    ]);
  });

  it("names a month a side has no step in by the percentage in force then", () => {
    expect(
      changedMonthsInWords(
        { "2026-03": 100 },
        { "2026-03": 100, "2026-12": 75 },
        wording,
      ),
    ).toEqual([{ month: "month 2026-12", before: "100%", after: "75%" }]);
  });

  it("names every month after where none changes what is in force", () => {
    expect(
      changedMonthsInWords(
        { "2026-03": 100 },
        { "2026-03": 100, "2026-06": 100 },
        wording,
      ),
    ).toEqual([
      { month: "month 2026-03", before: "100%", after: "100%" },
      { month: "month 2026-06", before: "100%", after: "100%" },
    ]);
  });

  it("names every month as new where there is no side before", () => {
    expect(changedMonthsInWords(undefined, { "2026-03": 50 }, wording)).toEqual(
      [{ month: "month 2026-03", before: "0%", after: "50%" }],
    );
  });
});
