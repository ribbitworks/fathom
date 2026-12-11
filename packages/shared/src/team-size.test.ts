// SPDX-License-Identifier: Apache-2.0

// Tests of a work's team size, worked out from its effort over a span of whole months or working
// days, and of the order of a feature's start and target cycles.

import { describe, expect, it } from "vitest";
import { startingPlanningSettings } from "./planning-settings.ts";
import {
  cycleOrderProblem,
  cycleSpan,
  startAfterTarget,
  targetBeforeStart,
  teamSize,
} from "./team-size.ts";
import type { TeamSizeSettings } from "./planning-settings.ts";

// 8 hours a day at 80% focus: 6.4 h a working day, and 128 h a month of 20 working days.
const settings: TeamSizeSettings = {
  ...startingPlanningSettings,
  bufferPercent: 10,
};

describe("a team size over whole months", () => {
  it("divides the effort with its buffer by a month's hours after focus for each month", () => {
    // Given 2,000 h from April to September: 2,200 h with the buffer over 6 months of 128 h
    const size = teamSize(
      2000,
      { start: { month: "2027-04" }, end: { month: "2027-09" } },
      settings,
    );

    // Then it needs 2.9 people, over the months from April's first day to September's last
    expect(size).toEqual({
      people: 2.9,
      first: "2027-04-01",
      last: "2027-09-30",
      months: 6,
      hoursEach: 128,
      bufferPercent: 10,
    });
  });

  it("counts a single month as one", () => {
    expect(
      teamSize(
        560,
        { start: { month: "2027-04" }, end: { month: "2027-06" } },
        settings,
      )?.people,
    ).toBe(1.6);
    expect(
      teamSize(
        128,
        { start: { month: "2027-04" }, end: { month: "2027-04" } },
        { ...settings, bufferPercent: 0 },
      )?.people,
    ).toBe(1);
  });
});

describe("a team size over working days", () => {
  // June 1 to August 13, 2027 holds 22, 22 and 10 working days, Monday to Friday.
  const workingDays = { first: "2027-06-01", last: "2027-08-13", days: 54 };

  it("divides the effort with its buffer by a working day's hours after focus for each working day", () => {
    // Given 160 h, 176 h with the buffer, from a day to a day
    const size = teamSize(
      160,
      {
        start: { day: workingDays.first },
        end: { day: workingDays.last },
      },
      settings,
    );

    // Then it needs 176 ÷ (54 × 6.4) people, to one decimal
    expect(size).toEqual({
      people: 0.5,
      first: workingDays.first,
      last: workingDays.last,
      workingDays: workingDays.days,
      hoursEach: 6.4,
      bufferPercent: 10,
    });
  });

  it("counts a month from its first day as a start, when the end is a day", () => {
    expect(
      teamSize(
        160,
        { start: { month: "2027-06" }, end: { day: workingDays.last } },
        settings,
      ),
    ).toMatchObject({ first: "2027-06-01", workingDays: workingDays.days });
  });

  it("counts a month to its last day as an end, when the start is a day", () => {
    expect(
      teamSize(
        160,
        { start: { day: "2027-06-01" }, end: { month: "2027-06" } },
        settings,
      ),
    ).toMatchObject({ last: "2027-06-30", workingDays: 22 });
  });

  it("counts only the working days the settings tick", () => {
    expect(
      teamSize(
        160,
        { start: { day: "2027-06-01" }, end: { month: "2027-06" } },
        { ...settings, workingDays: [0, 1, 2, 3] },
      ),
    ).toMatchObject({ workingDays: 18 });
  });
});

describe("no team size", () => {
  it("is worked out for work with no effort", () => {
    expect(
      teamSize(
        null,
        { start: { month: "2027-04" }, end: { month: "2027-06" } },
        settings,
      ),
    ).toBeUndefined();
  });

  it("is worked out for a span that ends before it starts", () => {
    expect(
      teamSize(
        100,
        { start: { month: "2027-06" }, end: { month: "2027-04" } },
        settings,
      ),
    ).toBeUndefined();
    expect(
      teamSize(
        100,
        { start: { day: "2027-06-05" }, end: { day: "2027-06-04" } },
        settings,
      ),
    ).toBeUndefined();
  });

  it("is worked out for a span with no working day", () => {
    // Given a Saturday to a Sunday
    expect(
      teamSize(
        100,
        { start: { day: "2027-06-05" }, end: { day: "2027-06-06" } },
        settings,
      ),
    ).toBeUndefined();
  });
});

describe("the span of a start cycle and a target cycle", () => {
  const cycle = (months: string[]) => ({
    months: months.map((month) => ({ month, share: 1 })),
  });

  it("runs from the start cycle's first month to the target cycle's last", () => {
    expect(
      cycleSpan(
        cycle(["2027-04", "2027-05", "2027-06"]),
        cycle(["2027-07", "2027-08", "2027-09"]),
      ),
    ).toEqual({ start: { month: "2027-04" }, end: { month: "2027-09" } });
  });

  it("is none for a cycle with no months", () => {
    expect(cycleSpan(cycle([]), cycle(["2027-07"]))).toBeUndefined();
    expect(cycleSpan(cycle(["2027-07"]), cycle([]))).toBeUndefined();
  });
});

describe("the order of a feature's start and target cycles", () => {
  const start = "2027-07-01";
  const target = "2027-04-01";

  it("refuses a start cycle after the target cycle, under Start cycle", () => {
    expect(cycleOrderProblem({ start, target }, "start")).toBe(
      startAfterTarget,
    );
    expect(startAfterTarget).toBe("Start cycle is after the Target cycle");
  });

  it("refuses a target cycle before the start cycle, under Target cycle", () => {
    expect(cycleOrderProblem({ start, target }, "target")).toBe(
      targetBeforeStart,
    );
    expect(targetBeforeStart).toBe("Target cycle is before the Start cycle");
  });

  it.each([
    ["the same cycle", target, target],
    ["a start before the target", target, start],
    ["no start cycle", null, target],
    ["no target cycle", start, null],
  ])("takes %s", (_case, startCycle, targetCycle) => {
    expect(
      cycleOrderProblem({ start: startCycle, target: targetCycle }, "start"),
    ).toBeUndefined();
  });
});
