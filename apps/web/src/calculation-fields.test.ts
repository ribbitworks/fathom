// SPDX-License-Identifier: Apache-2.0

// Tests for a calculated column's fields in its dialog: a calculation shown in them, the one they
// give, and a fixed duration refused.

import { describe, expect, it } from "vitest";
import { defaultClasses, type Field, type Permission } from "@fathom/shared";

import {
  calculationFrom,
  classWithPicks,
  columnsPicked,
  forOtherType,
  lengthProblem,
  noPicks,
  peopleOwnDays,
  picksOf,
} from "./calculation-fields.tsx";

// A reader who sees Personal and Confidential data.
const seesAll: Permission[] = ["personal:view", "confidential:view"];

const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const after = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";
const fields = [award, after].map((id) => ({ id }) as Field);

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
      expect(calculationFrom(type, picksOf(calculation, fields, []))).toEqual(
        calculation,
      );
    },
  );

  it("takes a bare fixed length in the unit chosen, and one typed with a unit in that unit", () => {
    const picks = { ...noPicks, start: "today", second: "length" };
    expect(
      calculationFrom("calculated_date", {
        ...picks,
        length: { text: "3", unit: "mo" },
      }),
    ).toEqual({
      start: { today: true },
      add: { length: { amount: 3, unit: "mo" } },
    });
    expect(
      calculationFrom("calculated_date", {
        ...picks,
        length: { text: "10 wd", unit: "mo" },
      }),
    ).toEqual({
      start: { today: true },
      add: { length: { amount: 10, unit: "wd" } },
    });
  });

  it("is empty for a column without one", () => {
    expect(picksOf(undefined, fields, [])).toEqual(noPicks);
  });

  it("keeps only the Start of a team size or end date", () => {
    const picks = picksOf(
      {
        start: { column: award },
        end: { column: after },
        effort: { column: "estimateHours" },
      },
      fields,
      [],
    );
    expect(picks).toEqual({ ...noPicks, start: award });
  });

  it("leaves a column not offered to be chosen again", () => {
    const picks = picksOf(
      { start: { column: award }, add: { column: after } },
      [],
      [],
    );
    expect([picks.start, picks.second]).toEqual(["", ""]);
  });

  it("names the columns picked, and keeps only the Start for the other type", () => {
    const picks = picksOf(
      { start: { column: award }, add: { column: after } },
      fields,
      [],
    );
    expect(columnsPicked(picks)).toEqual([award, after]);
    expect(
      columnsPicked({ ...noPicks, start: "today", second: "length" }),
    ).toEqual([]);
    expect(forOtherType(picks)).toEqual({ ...noPicks, start: award });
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
        length: { text: "1.5", unit: "mo" },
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

describe("the class a calculated column takes", () => {
  it("is its own, or the strictest column picked where that's stricter", () => {
    const classed = [
      { id: award, visibility: "confidential" },
      { id: after, visibility: null },
    ] as Field[];
    const picks = { ...noPicks, start: award, second: after };
    expect(classWithPicks("general", picks, classed, [])).toBe("confidential");
    expect(classWithPicks("personal", noPicks, classed, [])).toBe("personal");
  });

  it("takes the class of People's own date picked, such as a Personal Start", () => {
    const days = peopleOwnDays(
      { ...defaultClasses, startDate: "personal" },
      seesAll,
    );
    const picks = { ...noPicks, start: "startDate", second: "length" };
    expect(classWithPicks("general", picks, [], days)).toBe("personal");
  });
});

describe("People's own dates", () => {
  it("are named as their columns are, in their details' classes, those the reader sees", () => {
    const classes = { ...defaultClasses, endDate: "confidential" } as const;
    expect(peopleOwnDays(classes, seesAll)).toEqual([
      { value: "startDate", label: "Start", tier: "personal" },
      { value: "endDate", label: "End", tier: "confidential" },
    ]);
    expect(peopleOwnDays(classes, ["personal:view"])).toEqual([
      { value: "startDate", label: "Start", tier: "personal" },
    ]);
  });

  it("are shown and given back as a calculation's start and end", () => {
    const calculation = {
      start: { column: "startDate" },
      end: { column: "endDate" },
    } as const;
    const picks = picksOf(
      calculation,
      [],
      peopleOwnDays(defaultClasses, seesAll),
    );
    expect(calculationFrom("calculated_duration", picks)).toEqual(calculation);
    expect(columnsPicked(picks)).toEqual(["startDate", "endDate"]);
  });
});
