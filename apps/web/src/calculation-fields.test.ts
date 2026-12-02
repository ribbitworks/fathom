// SPDX-License-Identifier: Apache-2.0

// Tests for a calculated column's fields in its dialog: a calculation shown in them, the one they
// give, and a fixed duration refused.

import { describe, expect, it } from "vitest";
import {
  calculationFrom,
  lengthProblem,
  noPicks,
  picksOf,
} from "./calculation-fields.tsx";

const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const after = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";

describe("a calculation in the fields", () => {
  it.each([
    [
      "a column plus a column",
      "calculated_date",
      { start: { column: award }, add: { column: after } },
    ],
    [
      "today plus a fixed length",
      "calculated_date",
      { start: { today: true }, add: { length: { amount: -2, unit: "wk" } } },
    ],
    [
      "a fixed day to today",
      "calculated_duration",
      { start: { day: "2027-01-01" }, end: { today: true } },
    ],
    [
      "a column to a fixed day",
      "calculated_duration",
      { start: { column: award }, end: { day: "2027-12-31" } },
    ],
  ] as const)(
    "is shown and given back whole: %s",
    (_name, type, calculation) => {
      expect(calculationFrom(type, picksOf(calculation))).toEqual(calculation);
    },
  );

  it("is empty for a column without one", () => {
    expect(picksOf(undefined)).toEqual(noPicks);
  });

  it("gives none while a field is empty, a fixed day missing, or a fixed length refused", () => {
    expect(calculationFrom("calculated_date", noPicks)).toBeUndefined();
    expect(
      calculationFrom("calculated_duration", {
        ...noPicks,
        start: "day",
        second: "today",
      }),
    ).toBeUndefined();
    expect(
      calculationFrom("calculated_date", {
        ...noPicks,
        start: "today",
        second: "length",
        length: "1.5 mo",
      }),
    ).toBeUndefined();
  });
});

describe("a fixed duration", () => {
  it.each([
    ["", "Duration needed"],
    ["1.5 mo", "Type a whole number for Duration, such as 2 wk"],
    ["10 wd", undefined],
    ["10", undefined],
  ])("typed as %j: %s", (typed, problem) => {
    expect(lengthProblem(typed)).toBe(problem);
  });
});
