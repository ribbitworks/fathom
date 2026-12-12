// SPDX-License-Identifier: Apache-2.0

// Tests of a work's team size, worked out from its effort over a span of whole months or working
// days.

import { describe, expect, it } from "vitest";
import { startingPlanningSettings } from "./planning-settings.ts";
import {
  cycleSpan,
  activitySpanEnd,
  featureCycleMonths,
  peopleAllocated,
  spanOfValue,
  teamEndDay,
  teamGap,
  teamSize,
  teamSizeSchema,
  widestSpan,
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

  it("rounds to one decimal", () => {
    // 616 h over 3 months of 128 h is 1.604 people.
    expect(
      teamSize(
        560,
        { start: { month: "2027-04" }, end: { month: "2027-06" } },
        settings,
      )?.people,
    ).toBe(1.6);
  });

  it("counts a single month as one", () => {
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
  it("runs from the start cycle's first month to the target cycle's last", () => {
    expect(
      cycleSpan(
        ["2027-04", "2027-05", "2027-06"],
        ["2027-07", "2027-08", "2027-09"],
      ),
    ).toEqual({ start: { month: "2027-04" }, end: { month: "2027-09" } });
  });

  it("is none for a cycle with no months", () => {
    expect(cycleSpan([], ["2027-07"])).toBeUndefined();
    expect(cycleSpan(["2027-07"], [])).toBeUndefined();
  });
});

describe("the people allocated over a span", () => {
  it("divides the hours by a month's hours for each month of the span, to one decimal", () => {
    // 1,920 h over April to September, 6 months of 128 h, is 2.5 people.
    expect(peopleAllocated(1920, 6, 128)).toBe(2.5);
    // 1,024 h over 6 months of 128 h is 1.33 people.
    expect(peopleAllocated(1024, 6, 128)).toBe(1.3);
  });

  it("is none over a span holding no month", () => {
    expect(peopleAllocated(128, 0, 128)).toBeUndefined();
  });
});

describe("a team short or over", () => {
  it("is short by how many fewer people are allocated than the team size", () => {
    expect(teamGap(2.9, 2.5)).toEqual({ short: 0.4 });
  });

  it("is over by how many more people are allocated than the team size", () => {
    expect(teamGap(1.4, 1.5)).toEqual({ over: 0.1 });
  });

  it("is neither when the two are equal", () => {
    expect(teamGap(1.6, 1.6)).toBeUndefined();
  });
});

describe("a team size sent", () => {
  it("is read back as it was worked out, over months or working days", () => {
    const months = teamSize(
      2000,
      { start: { month: "2027-04" }, end: { month: "2027-09" } },
      settings,
    );
    const days = teamSize(
      176,
      { start: { month: "2027-06" }, end: { day: "2027-08-13" } },
      settings,
    );
    expect(teamSizeSchema.parse(months)).toEqual(months);
    expect(teamSizeSchema.parse(days)).toEqual(days);
  });
});

describe("where an activity's span ends", () => {
  const sources = {
    projectLastDay: (projectId: string) =>
      projectId === "p-dated" ? "2027-08-20" : null,
    releaseLastCycle: (releaseId: string) =>
      releaseId === "r-1" ? { name: "27.2", endsOn: "2027-06-30" } : undefined,
  };
  const ending = (fields: {
    neededBy?: string;
    projectId?: string;
    releaseId?: string;
  }) =>
    activitySpanEnd(
      { neededBy: null, projectId: null, releaseId: null, ...fields },
      sources,
    );

  it("is the month it is needed by, before its project's", () => {
    expect(ending({ neededBy: "2027-07", projectId: "p-dated" })).toEqual({
      end: { month: "2027-07" },
      name: { field: "neededBy" },
    });
  });

  it("is its project's last milestone's day", () => {
    expect(ending({ projectId: "p-dated" })).toEqual({
      end: { day: "2027-08-20" },
      name: { field: "project" },
    });
  });

  it("is its release's last cycle's last month, named", () => {
    expect(ending({ releaseId: "r-1" })).toEqual({
      end: { month: "2027-06" },
      name: { field: "release", cycle: "27.2" },
    });
  });

  it("is none without an end, or where its project or release gives none", () => {
    expect([
      ending({}),
      ending({ projectId: "p-undated" }),
      ending({ releaseId: "r-2" }),
    ]).toEqual([undefined, undefined, undefined]);
  });
});

describe("a feature's first and last cycles' months", () => {
  const streamId = "10000000-0000-4000-8000-000000000001";
  const quarter = (startsOn: string, months: string[]) => ({
    startsOn,
    endsOn: startsOn,
    name: startsOn,
    months: months.map((month) => ({ month, share: 1 })),
  });
  const streams = [
    {
      id: streamId,
      cycles: [
        quarter("2027-01-01", ["2027-01", "2027-02", "2027-03"]),
        quarter("2027-04-01", ["2027-04", "2027-05", "2027-06"]),
      ],
      liveCycles: [],
    },
  ] as unknown as Parameters<typeof featureCycleMonths>[1];
  const feature = (startCycle: string | null, targetCycle: string | null) => ({
    startStreamId: startCycle === null ? null : streamId,
    startCycle,
    targetStreamId: targetCycle === null ? null : streamId,
    targetCycle,
  });

  it("are its start cycle's and target cycle's", () => {
    expect(
      featureCycleMonths(feature("2027-01-01", "2027-04-01"), streams),
    ).toEqual({
      first: ["2027-01", "2027-02", "2027-03"],
      last: ["2027-04", "2027-05", "2027-06"],
    });
  });

  it("take either cycle alone as both", () => {
    const start = ["2027-01", "2027-02", "2027-03"];
    expect(featureCycleMonths(feature("2027-01-01", null), streams)).toEqual({
      first: start,
      last: start,
    });
  });

  it("are none without a cycle, or for one its schedule doesn't hold", () => {
    expect(featureCycleMonths(feature(null, null), streams)).toBeUndefined();
    expect(
      featureCycleMonths(feature(null, "2031-01-01"), streams),
    ).toBeUndefined();
  });
});

describe("the day a team ends its work", () => {
  it("counts the working days the effort with its buffer takes the team, from the start day as the first", () => {
    // Given 2,400 h, 2,640 h with the buffer, for 3 people at 6.4 h a working day: 137.5 days
    const end = teamEndDay(2400, { day: "2027-04-01" }, 3, settings);

    // Then the team works 138 working days, from Thu Apr 1 to Mon Oct 11, 2027
    expect(end).toEqual({
      day: "2027-10-11",
      first: "2027-04-01",
      workingDays: 138,
      people: 3,
      hoursEach: 6.4,
      bufferPercent: 10,
    });
  });

  it("starts a month on its first day", () => {
    expect(teamEndDay(64, { month: "2027-03" }, 1, settings)?.day).toBe(
      "2027-03-15",
    );
  });

  it("takes a whole working day for any part of one", () => {
    const end = teamEndDay(1, { day: "2027-03-01" }, 1, settings);
    expect(end?.workingDays).toBe(1);
    expect(end?.day).toBe("2027-03-01");
  });

  it("counts a whole number of working days as whole, whatever the division leaves over", () => {
    // 84 h at 70% focus is 5.6 h a day, so exactly 15 days for one person
    const seventy = { ...settings, focusPercent: 70, bufferPercent: 0 };
    expect(teamEndDay(84, { day: "2027-03-01" }, 1, seventy)?.workingDays).toBe(
      15,
    );
  });

  it("is none for a team too small to end the work in any likely time", () => {
    expect(
      teamEndDay(64, { day: "2027-03-01" }, 0.0001, settings),
    ).toBeUndefined();
  });

  it("is none without effort, or without a team of more than nobody", () => {
    const start = { day: "2027-03-01" };
    expect(teamEndDay(null, start, 2, settings)).toBeUndefined();
    expect(teamEndDay(64, start, null, settings)).toBeUndefined();
    expect(teamEndDay(64, start, 0, settings)).toBeUndefined();
    expect(teamEndDay(64, start, -1, settings)).toBeUndefined();
  });
});

describe("the span of a column's values", () => {
  const cycles = new Map([
    ["s1 2027-04-01", ["2027-04", "2027-05", "2027-06"]],
  ]);
  const monthsOf = (value: string) => cycles.get(value);

  it("covers a day, a month or a cycle's months", () => {
    expect(spanOfValue("2027-04-12", monthsOf)).toEqual({
      start: { day: "2027-04-12" },
      end: { day: "2027-04-12" },
    });
    expect(spanOfValue("2027-04", monthsOf)).toEqual({
      start: { month: "2027-04" },
      end: { month: "2027-04" },
    });
    expect(spanOfValue("s1 2027-04-01", monthsOf)).toEqual({
      start: { month: "2027-04" },
      end: { month: "2027-06" },
    });
  });

  it("covers nothing for any other value", () => {
    expect(spanOfValue("Harbour", monthsOf)).toBeUndefined();
  });

  it("runs from the earliest first day to the latest last day of several", () => {
    // Given a day, a cycle and a month, the month ending last and the day starting first
    const spans = ["2027-03-15", "s1 2027-04-01", "2027-07"].flatMap(
      (value) => spanOfValue(value, monthsOf) ?? [],
    );

    // Then together they run from the day to the month
    expect(widestSpan(spans)).toEqual({
      start: { day: "2027-03-15" },
      end: { month: "2027-07" },
    });
    expect(widestSpan([...spans].reverse())).toEqual(widestSpan(spans));
    expect(widestSpan(spans.slice(1, 2))).toEqual({
      start: { month: "2027-04" },
      end: { month: "2027-06" },
    });
    expect(widestSpan([])).toBeUndefined();
  });
});
