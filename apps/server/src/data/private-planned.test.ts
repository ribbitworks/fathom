// SPDX-License-Identifier: Apache-2.0

// Unit tests for a person as submitting compares a private change planned for a later day: with the
// values approved for exactly that day since it began.

import { describe, expect, it } from "vitest";
import { liveOnOwnDays, type Planned } from "./private-planned.ts";
import { privateChange } from "./test-private-changes.ts";

const began = new Date("2026-06-15T09:00:00Z");
const before = new Date("2026-06-14T09:00:00Z");
const after = new Date("2026-06-16T09:00:00Z");
const live = { managerId: "person-1", managerFrom: "2025-01-01" };
const planned: Planned[] = [
  {
    field: "managerId",
    dayField: "managerFrom",
    fromDate: "2099-01-01",
    value: "person-2",
    approvedAt: [after],
  },
  {
    field: "positionId",
    dayField: "positionFrom",
    fromDate: "2099-03-01",
    value: "lead",
    approvedAt: [before, after],
  },
];

describe("a person as a change planned for a later day is compared with", () => {
  it("holds each value approved for the change's own day, with that day", () => {
    const row = privateChange(
      {
        managerId: "person-3",
        managerFrom: "2099-01-01",
        positionId: "engineer",
        positionFrom: "2099-03-01",
      },
      live,
    );

    expect(liveOnOwnDays(live, { ...row, since: began }, planned)).toEqual({
      managerId: "person-2",
      managerFrom: "2099-01-01",
      positionId: "lead",
      positionFrom: "2099-03-01",
    });
  });

  it("is as it is live where nothing was approved for that day", () => {
    const row = privateChange(
      { managerId: "person-3", managerFrom: "2099-02-01" },
      live,
    );

    expect(liveOnOwnDays(live, row, planned)).toBe(live);
    expect(liveOnOwnDays(undefined, row, planned)).toBeUndefined();
  });

  it("is as it is live where the plan for that day was approved before the change began", () => {
    const row = {
      ...privateChange(
        { managerId: "person-3", managerFrom: "2099-01-01" },
        live,
      ),
      since: began,
    };
    const approvedBefore = planned.map((plan) => ({
      ...plan,
      approvedAt: [before],
    }));

    expect(liveOnOwnDays(live, row, approvedBefore)).toBe(live);
  });
});
