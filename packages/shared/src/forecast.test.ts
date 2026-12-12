// SPDX-License-Identifier: Apache-2.0

// Tests for the forecast of work: delivered hours, the effort needed, a work's planned months and
// how its effort spreads over them.

import { describe, expect, it } from "vitest";
import {
  coverageByMonth,
  effortNeeded,
  isForecast,
  plannedMonths,
  cycleMonthsOf,
  allocationHours,
  hoursAllocated,
  remainingHours,
} from "./forecast.ts";

const settings = {
  hoursPerDay: 8,
  daysPerMonth: 20,
  focusPercent: 80,
};

describe("isForecast", () => {
  it("forecasts work still to be done, and none done or cancelled", () => {
    expect(isForecast("in-progress")).toBe(true);
    expect(isForecast("planned")).toBe(true);
    expect(isForecast(null)).toBe(true);
    expect(isForecast("done")).toBe(false);
    expect(isForecast("cancelled")).toBe(false);
  });
});

describe("effortNeeded", () => {
  it("adds the buffer to the estimate", () => {
    expect(effortNeeded(100, 20)).toBe(120);
    expect(effortNeeded(100, 0)).toBe(100);
  });

  it("gives an exact figure where dividing first would drift", () => {
    expect(effortNeeded(50, 15)).toBe(57.5);
  });

  it("needs nothing known without an estimate", () => {
    expect(effortNeeded(null, 20)).toBeUndefined();
    expect(effortNeeded(undefined, 20)).toBeUndefined();
  });
});

describe("cycleMonthsOf", () => {
  const streams = [
    {
      id: "s-majors",
      cycles: [
        {
          startsOn: "2027-01-01",
          endsOn: "2027-03-31",
          name: "27.1",
          months: ["2027-01", "2027-02", "2027-03"].map((month) => ({
            month,
            share: 1,
          })),
        },
      ],
    },
  ];

  it("gives the months of the cycle named", () => {
    expect(cycleMonthsOf("s-majors", "2027-01-01", streams)).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
  });

  it("gives a cycle's months as it is live while a draft changes its schedule's cycles", () => {
    const [drafted] = streams;
    const live = [
      {
        ...drafted,
        cycles: [],
        liveCycles: drafted?.cycles ?? [],
        id: "s-majors",
      },
    ];
    expect(cycleMonthsOf("s-majors", "2027-01-01", live)).toHaveLength(3);
  });

  it("gives none for no cycle, or one no longer laid out", () => {
    expect(cycleMonthsOf(null, null, streams)).toBeUndefined();
    expect(cycleMonthsOf("s-majors", "2029-01-01", streams)).toBeUndefined();
  });
});

describe("plannedMonths", () => {
  it("takes the span's months, from its first month to its last", () => {
    expect(
      plannedMonths({ firstMonth: "2027-04", lastMonth: "2027-09" }, "2026-11"),
    ).toEqual([
      "2027-04",
      "2027-05",
      "2027-06",
      "2027-07",
      "2027-08",
      "2027-09",
    ]);
  });

  it("runs from the current month to the last month with no first month", () => {
    expect(plannedMonths({ lastMonth: "2027-01" }, "2026-11")).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
  });

  it("runs to the last month alone from a first month after it", () => {
    expect(
      plannedMonths({ firstMonth: "2027-06", lastMonth: "2027-01" }, "2026-11"),
    ).toEqual(["2026-11", "2026-12", "2027-01"]);
  });

  it("is the current month alone once the last month has passed", () => {
    expect(plannedMonths({ lastMonth: "2026-06" }, "2026-11")).toEqual([
      "2026-11",
    ]);
  });

  it("is none with no last month", () => {
    expect(plannedMonths({ firstMonth: "2027-01" }, "2026-11")).toBeUndefined();
    expect(plannedMonths({ lastMonth: null }, "2026-11")).toBeUndefined();
  });
});

describe("coverageByMonth", () => {
  it("spreads what is left after past months evenly over the months to come", () => {
    // Given 120 h needed over January to March, seen in February, with 30 h allocated in January
    const coverage = coverageByMonth({
      effort: 120,
      plan: { firstMonth: "2027-01", lastMonth: "2027-03" },
      allocatedByMonth: new Map([
        ["2027-01", 30],
        ["2027-02", 40],
        ["2027-03", 20],
      ]),
      currentMonth: "2027-02",
    });

    // Then January shows its hours alone, and the 90 h left are split between February and March
    expect(coverage).toEqual({
      months: [
        { month: "2027-01", allocated: 30 },
        { month: "2027-02", allocated: 40, needed: 45 },
        { month: "2027-03", allocated: 20, needed: 45 },
      ],
    });
  });

  it("spreads the effort over a cycle wholly to come", () => {
    const coverage = coverageByMonth({
      effort: 60,
      plan: { firstMonth: "2027-03", lastMonth: "2027-04" },
      allocatedByMonth: new Map(),
      currentMonth: "2027-01",
    });
    expect(coverage.months).toEqual([
      { month: "2027-03", allocated: 0, needed: 30 },
      { month: "2027-04", allocated: 0, needed: 30 },
    ]);
  });

  it("shows a month allocated outside the plan with its hours alone, the need kept to the plan", () => {
    // Given 90 h planned over January to March, seen in January, with 10 h allocated in June
    const coverage = coverageByMonth({
      effort: 90,
      plan: { firstMonth: "2027-01", lastMonth: "2027-03" },
      allocatedByMonth: new Map([["2027-06", 10]]),
      currentMonth: "2027-01",
    });

    // Then each planned month needs 30 h, and June shows its 10 h alone
    expect(coverage.months).toEqual([
      { month: "2027-01", allocated: 0, needed: 30 },
      { month: "2027-02", allocated: 0, needed: 30 },
      { month: "2027-03", allocated: 0, needed: 30 },
      { month: "2027-06", allocated: 10 },
    ]);
  });

  it("needs nothing more once past months have covered the effort", () => {
    const coverage = coverageByMonth({
      effort: 20,
      plan: { firstMonth: "2027-01", lastMonth: "2027-02" },
      allocatedByMonth: new Map([["2027-01", 30]]),
      currentMonth: "2027-02",
    });
    expect(coverage.months.at(-1)).toEqual({
      month: "2027-02",
      allocated: 0,
      needed: 0,
    });
  });

  it("needs what is left in the current month once the plan has passed", () => {
    const coverage = coverageByMonth({
      effort: 50,
      plan: { firstMonth: "2027-01", lastMonth: "2027-01" },
      allocatedByMonth: new Map([["2027-01", 30]]),
      currentMonth: "2027-04",
    });
    expect(coverage.months).toEqual([
      { month: "2027-01", allocated: 30 },
      { month: "2027-04", allocated: 0, needed: 20 },
    ]);
  });

  it("shows allocated hours alone for a work with no effort", () => {
    const coverage = coverageByMonth({
      effort: undefined,
      plan: { lastMonth: "2026-12" },
      allocatedByMonth: new Map([["2026-11", 16]]),
      currentMonth: "2026-11",
    });
    expect(coverage).toEqual({
      months: [
        { month: "2026-11", allocated: 16 },
        { month: "2026-12", allocated: 0 },
      ],
    });
  });

  it("needs what is left Later with no months planned, its allocated months shown alone", () => {
    expect(
      coverageByMonth({
        effort: 80,
        plan: {},
        allocatedByMonth: new Map([
          ["2026-10", 30],
          ["2026-12", 8],
        ]),
        currentMonth: "2026-11",
      }),
    ).toEqual({
      months: [
        { month: "2026-10", allocated: 30 },
        { month: "2026-12", allocated: 8 },
      ],
      later: { needed: 50 },
    });
    expect(
      coverageByMonth({
        effort: undefined,
        plan: {},
        allocatedByMonth: new Map(),
        currentMonth: "2026-11",
      }),
    ).toEqual({ months: [] });
  });
});

describe("allocationHours", () => {
  it("gives a whole month's hours after focus", () => {
    // 8 h × 20 days = 160 h, at 80% focus.
    expect(allocationHours(settings)).toBe(128);
    expect(
      allocationHours({ hoursPerDay: 7.5, daysPerMonth: 21, focusPercent: 70 }),
    ).toBe(110.25);
  });
});

describe("hoursAllocated", () => {
  const hours = 128;

  it("counts every month at the percentage in force, between the months it changes in, and none after it stops", () => {
    expect(
      hoursAllocated({ "2027-03": 50, "2027-05": null }, hours, [
        "2027-02",
        "2027-03",
        "2027-04",
        "2027-05",
      ]),
    ).toBe(64 + 64);
  });
});

describe("remainingHours", () => {
  it("takes the hours allocated off those needed, below zero once over, and none without an estimate", () => {
    expect([
      remainingHours(384, 256),
      remainingHours(144, 150),
      remainingHours(null, 40),
    ]).toEqual([128, -6, undefined]);
  });
});
