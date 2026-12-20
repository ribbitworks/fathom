// SPDX-License-Identifier: Apache-2.0

// Unit tests of where a person's Show on org chart opens the chart.

import { describe, expect, it } from "vitest";
import { orgChartSearchOf } from "./org-chart-link.ts";

const today = "2026-06-15";
const person = (dates: {
  startDate?: string | null;
  endDate?: string | null;
}) => ({
  employeeId: "E1",
  startDate: null,
  endDate: null,
  ...dates,
});

describe("Show on org chart", () => {
  it("opens today's chart on someone employed today", () => {
    expect(
      orgChartSearchOf(person({ startDate: "2020-01-01" }), today, false),
    ).toEqual({
      person: "E1",
    });
  });

  it("opens the chart on the start day of someone not yet started, for a role that may show it", () => {
    expect(
      orgChartSearchOf(person({ startDate: "2026-09-01" }), today, true),
    ).toEqual({
      person: "E1",
      day: "2026-09-01",
    });
  });

  it("offers no link to someone not yet started for a role that can't show later days", () => {
    expect(
      orgChartSearchOf(person({ startDate: "2026-09-01" }), today, false),
    ).toBeUndefined();
  });

  it("shows those who have left for someone who has", () => {
    expect(
      orgChartSearchOf(person({ endDate: "2026-01-31" }), today, false),
    ).toEqual({
      person: "E1",
      departed: "shown",
    });
  });
});
