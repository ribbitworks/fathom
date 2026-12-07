// SPDX-License-Identifier: Apache-2.0

// Tests for a timeline as the API sends it, days with their changes, each change's field one known,
// and the next day it changes after a day shown.

import { describe, expect, it } from "vitest";
import { nextChangeDay, timelineSchema } from "./timeline.ts";

describe("a timeline", () => {
  it("takes days with changes, and refuses a day with none or a field it doesn't know", () => {
    const day = {
      day: "2026-03-02",
      changes: [
        {
          field: "manager",
          value: { id: "m1", name: "Fictional Ana" },
          others: 2,
        },
      ],
    };
    expect(timelineSchema.safeParse({ days: [day] }).success).toBe(true);
    expect(
      timelineSchema.safeParse({ days: [{ ...day, changes: [] }] }).success,
    ).toBe(false);
    expect(
      timelineSchema.safeParse({
        days: [{ ...day, changes: [{ field: "salary" }] }],
      }).success,
    ).toBe(false);
  });
});

describe("the next day a timeline changes", () => {
  const days = ["2021-06-07", "2027-03-01", "2027-04-05"].map((day) => ({
    day,
    changes: [{ field: "start" as const }],
  }));

  it("is the first day after the day shown", () => {
    expect(nextChangeDay(days, "2026-12-06")?.day).toBe("2027-03-01");
  });

  it("isn't the day shown itself", () => {
    expect(nextChangeDay(days, "2027-03-01")?.day).toBe("2027-04-05");
  });

  it("is none after the last day, or for a timeline with no days", () => {
    expect(nextChangeDay(days, "2027-04-05")).toBeUndefined();
    expect(nextChangeDay(days.slice(0, 0), "2026-12-06")).toBeUndefined();
  });
});
