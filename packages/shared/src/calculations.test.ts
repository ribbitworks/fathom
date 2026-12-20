// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns: which calculations are refused, the columns one uses, and the day
// or span each works out from a row's values and today.

import { describe, expect, it } from "vitest";
import {
  builtInDayOf,
  type Calculation,
  calculatedDay,
  calculatedSpan,
  calculationInWords,
  calculationProblem,
  calculationSchema,
  columnsUsed,
  columnsReached,
  isCalculatedType,
  leadsTo,
  type RowInputs,
} from "./calculations.ts";
import { defaultClasses } from "./data-classes.ts";
import type { Duration } from "./durations.ts";
import { startingWorkingWeek } from "./working-week.ts";

const monToFri = startingWorkingWeek.workingDays;
const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const delivery = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61";
const after = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";
const today = "2027-04-05";

const row = (
  days: Record<string, string>,
  lengths: Record<string, Duration> = {},
): RowInputs => ({
  day: (column) => new Map(Object.entries(days)).get(column),
  length: (column) => new Map(Object.entries(lengths)).get(column),
});

describe("calculationSchema", () => {
  it.each([
    [
      "a column plus a column",
      { start: { column: award }, add: { column: after } },
    ],
    [
      "today plus a fixed length",
      { start: { today: true }, add: { length: { amount: 10, unit: "wd" } } },
    ],
    [
      "a fixed day to a column",
      { start: { day: "2027-01-01" }, end: { column: delivery } },
    ],
    [
      "People's own Start to their End",
      { start: { column: "startDate" }, end: { column: "endDate" } },
    ],
  ])("takes %s", (_name, calculation) => {
    expect(calculationSchema.safeParse(calculation).success).toBe(true);
  });

  it.each([
    [
      "both an Add and an End",
      {
        start: { today: true },
        add: { column: after },
        end: { column: delivery },
      },
    ],
    ["neither an Add nor an End", { start: { today: true } }],
    [
      "a day that doesn't exist",
      { start: { day: "2027-02-30" }, end: { column: delivery } },
    ],
    [
      "part of a unit",
      {
        start: { column: award },
        add: { length: { amount: 1.5, unit: "mo" } },
      },
    ],
    [
      "two kinds of start",
      { start: { today: true, column: award }, end: { column: delivery } },
    ],
    [
      "a built-in detail that isn't a day People offers",
      { start: { column: "managerFrom" }, end: { column: delivery } },
    ],
  ])("refuses %s", (_name, calculation) => {
    expect(calculationSchema.safeParse(calculation).success).toBe(false);
  });
});

describe("calculationProblem", () => {
  const fixedLength = { length: { amount: 10, unit: "wd" } } as const;
  it.each<[string, string, Calculation, string | undefined]>([
    [
      "a column plus a fixed length",
      "calculated_date",
      { start: { column: award }, add: fixedLength },
      undefined,
    ],
    [
      "a fixed day plus a column",
      "calculated_date",
      { start: { day: "2027-05-31" }, add: { column: after } },
      undefined,
    ],
    [
      "today plus a fixed length",
      "calculated_date",
      { start: { today: true }, add: fixedLength },
      undefined,
    ],
    [
      "a fixed day plus a fixed length",
      "calculated_date",
      { start: { day: "2027-05-31" }, add: fixedLength },
      "Start or Add needs to be a column.",
    ],
    [
      "today to a fixed day",
      "calculated_duration",
      { start: { today: true }, end: { day: "2027-12-31" } },
      undefined,
    ],
    [
      "a fixed day to today",
      "calculated_duration",
      { start: { day: "2027-01-01" }, end: { today: true } },
      undefined,
    ],
    [
      "a column to today",
      "calculated_duration",
      { start: { column: award }, end: { today: true } },
      undefined,
    ],
    [
      "today to today",
      "calculated_duration",
      { start: { today: true }, end: { today: true } },
      "Start or End needs to be a column.",
    ],
    [
      "two fixed days",
      "calculated_duration",
      { start: { day: "2027-01-01" }, end: { day: "2027-12-31" } },
      "Start or End needs to be a column.",
    ],
    [
      "an End for a calculated date",
      "calculated_date",
      { start: { column: award }, end: { column: delivery } },
      "Choose what to add.",
    ],
    [
      "an Add for a calculated duration",
      "calculated_duration",
      { start: { column: award }, add: fixedLength },
      "Choose an end.",
    ],
  ])("for %s", (_name, type, calculation, problem) => {
    expect(calculationProblem(type, calculation)).toBe(problem);
  });
});

describe("isCalculatedType", () => {
  it("is true of the calculated types alone", () => {
    expect(isCalculatedType("calculated_date")).toBe(true);
    expect(isCalculatedType("calculated_duration")).toBe(true);
    expect(isCalculatedType("calculated_team_size")).toBe(true);
    expect(isCalculatedType("calculated_end_date")).toBe(true);
    expect(isCalculatedType("date")).toBe(false);
  });
});

describe("columnsUsed", () => {
  it("names each column a calculation uses, and no fixed day, length or today", () => {
    expect(
      columnsUsed({ start: { column: award }, add: { column: after } }),
    ).toEqual([award, after]);
    expect(
      columnsUsed({ start: { today: true }, end: { column: delivery } }),
    ).toEqual([delivery]);
    expect(
      columnsUsed({
        start: { day: "2027-01-01" },
        add: { length: { amount: 1, unit: "wk" } },
      }),
    ).toEqual([]);
  });
});

describe("leadsTo", () => {
  const follows = new Map([
    [award, [delivery]],
    [delivery, [after, award]],
    [after, []],
  ]);
  const followed = (column: string) => follows.get(column) ?? [];

  it("is true where a column used reaches the target through the columns each uses", () => {
    expect(leadsTo([award], followed, after)).toBe(true);
    expect(leadsTo([after], followed, award)).toBe(false);
  });

  it("ends on a loop among the columns followed", () => {
    expect(leadsTo([award], followed, "estimateHours")).toBe(false);
  });

  it("reaches each column once, through a loop", () => {
    expect(columnsReached([award], followed).toSorted()).toEqual(
      [award, delivery, after].toSorted(),
    );
  });
});

describe("calculatedDay", () => {
  const kickOff: Calculation = {
    start: { column: award },
    add: { column: after },
  };

  it("is the start's day plus the row's length, the start counting as day 1", () => {
    expect(
      calculatedDay(
        kickOff,
        row({ [award]: "2027-01-11" }, { [after]: { amount: 1, unit: "wk" } }),
        today,
        monToFri,
      ),
    ).toEqual({ day: "2027-01-17" });
  });

  it("is the length to add, from the start's column, while the start has no day", () => {
    expect(
      calculatedDay(
        kickOff,
        row({}, { [after]: { amount: 2, unit: "wk" } }),
        today,
        monToFri,
      ),
    ).toEqual({
      offset: { amount: 2, unit: "wk" },
      from: award,
    });
  });

  it("is nothing while there's no length to add", () => {
    expect(
      calculatedDay(kickOff, row({ [award]: "2027-01-11" }), today, monToFri),
    ).toBeUndefined();
  });

  it("starts on today, or a fixed day, plus a fixed length", () => {
    const tenWorkingDays = { length: { amount: 10, unit: "wd" } } as const;
    expect(
      calculatedDay(
        { start: { today: true }, add: tenWorkingDays },
        row({}),
        today,
        monToFri,
      ),
    ).toEqual({
      day: "2027-04-16",
    });
    expect(
      calculatedDay(
        { start: { day: "2027-05-31" }, add: { column: after } },
        row({}, { [after]: { amount: -1, unit: "mo" } }),
        today,
        monToFri,
      ),
    ).toEqual({ day: "2027-05-01" });
  });

  it("is nothing for a span's calculation", () => {
    expect(
      calculatedDay(
        { start: { column: award }, end: { today: true } },
        row({ [award]: "2027-01-11" }),
        today,
        monToFri,
      ),
    ).toBeUndefined();
  });
});

describe("calculatedSpan", () => {
  const awardToDelivery: Calculation = {
    start: { column: award },
    end: { column: delivery },
  };

  it("is the days from the start to the end", () => {
    expect(
      calculatedSpan(
        awardToDelivery,
        row({ [award]: "2027-01-11", [delivery]: "2027-03-01" }),
        today,
      ),
    ).toEqual({
      start: "2027-01-11",
      end: "2027-03-01",
    });
  });

  it("is reversed where the end is before the start", () => {
    expect(
      calculatedSpan(
        awardToDelivery,
        row({ [award]: "2027-03-01", [delivery]: "2027-01-11" }),
        today,
      ),
    ).toBe("reversed");
  });

  it("is nothing while either has no day", () => {
    expect(
      calculatedSpan(awardToDelivery, row({ [award]: "2027-01-11" }), today),
    ).toBeUndefined();
    expect(
      calculatedSpan(awardToDelivery, row({ [delivery]: "2027-01-11" }), today),
    ).toBeUndefined();
  });

  it("runs from today, or to a fixed day", () => {
    expect(
      calculatedSpan(
        { start: { today: true }, end: { day: "2027-12-31" } },
        row({}),
        today,
      ),
    ).toEqual({
      start: today,
      end: "2027-12-31",
    });
  });

  it("is nothing for a date's calculation", () => {
    expect(
      calculatedSpan(
        { start: { today: true }, add: { column: after } },
        row({}),
        today,
      ),
    ).toBeUndefined();
  });
});

describe("calculationInWords", () => {
  const name = (id: string) => (id === award ? "Contract award" : undefined);

  it.each<[string, Calculation, string]>([
    [
      "a column plus a column",
      { start: { column: award }, add: { column: after } },
      "Contract award + A column",
    ],
    [
      "a fixed day plus a fixed length",
      {
        start: { day: "2027-05-31" },
        add: { length: { amount: -1, unit: "wk" } },
      },
      "2027-05-31 + −1 wk",
    ],
    [
      "today to a column",
      { start: { today: true }, end: { column: award } },
      "Today to Contract award",
    ],
    [
      "People's own Start, as its column is named",
      {
        start: { column: "startDate" },
        add: { length: { amount: 3, unit: "mo" } },
      },
      "Start + 3 mo",
    ],
  ])("names %s", (_name, calculation, words) => {
    expect(calculationInWords(calculation, name)).toBe(words);
  });
});

describe("builtInDayOf", () => {
  it("names People's own date as its column and its detail, in the detail's class", () => {
    expect(
      builtInDayOf("endDate", { ...defaultClasses, endDate: "confidential" }),
    ).toEqual({
      key: "endDate",
      name: "End",
      detail: "End date",
      tier: "confidential",
    });
  });
});
