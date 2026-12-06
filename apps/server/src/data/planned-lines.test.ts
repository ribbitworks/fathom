// SPDX-License-Identifier: Apache-2.0

// Tests for which lines are planned for a later day, and who is told of them.

import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import { plansLine, withoutUnseenDays } from "./planned-lines.ts";

// A reader who sees every day but those of future reorganizations.
const noPlans = {
  futureReorganizations: false,
  managerHistory: true,
  plannedValues: true,
  pastValues: true,
};

describe("a line planned for a later day", () => {
  const today = "2026-06-15";
  const waiting = {
    action: "changed" as const,
    state: "waiting" as const,
    reason: null,
    sequence: 1,
  };

  it("is one from after today, but not someone's first, from their start", () => {
    expect(plansLine({ managerFrom: "2026-07-01" }, today)).toBe(true);
    expect(plansLine({ managerFrom: today }, today)).toBe(false);
    expect(
      plansLine({ managerFrom: "2026-07-01", startDate: "2026-07-01" }, today),
    ).toBe(false);
    expect(plansLine({}, today)).toBe(false);
  });

  it("is left out of drafts, with any change left empty", () => {
    const drafts = new Map<string, Draft>([
      [
        "planned",
        {
          ...waiting,
          fields: { managerId: "m", managerFrom: "2026-07-01" },
        },
      ],
      [
        "renamed too",
        {
          ...waiting,
          fields: {
            managerId: "m",
            managerFrom: "2026-07-01",
            preferredName: "Fictional Renamed",
          },
        },
      ],
      [
        "starting",
        {
          ...waiting,
          fields: {
            managerId: "m",
            managerFrom: "2026-07-01",
            startDate: "2026-07-01",
          },
        },
      ],
    ]);
    const shown = withoutUnseenDays(drafts, () => null, today, noPlans);
    expect([...shown.keys()]).toEqual(["renamed too", "starting"]);
    expect(shown.get("renamed too")?.fields).toEqual({
      preferredName: "Fictional Renamed",
    });
  });
});

describe("a plan in a person drafted to be added", () => {
  const today = "2026-06-15";

  it("is left out, keeping the person, while a first line from their start and a removal stay", () => {
    const added = (fields: Record<string, unknown>): Draft => ({
      action: "created",
      state: "waiting",
      reason: null,
      sequence: 1,
      fields: { preferredName: "Fictional Newcomer", ...fields },
    });
    const drafts = new Map<string, Draft>([
      [
        "started",
        added({
          startDate: "2024-01-01",
          managerId: "m",
          managerFrom: "2026-09-01",
        }),
      ],
      [
        "starting",
        added({
          startDate: "2026-09-01",
          managerId: "m",
          managerFrom: "2026-09-01",
        }),
      ],
      [
        "removed",
        {
          action: "deleted",
          state: "waiting",
          reason: null,
          sequence: 2,
          fields: {},
        },
      ],
    ]);
    const shown = withoutUnseenDays(drafts, () => null, today, noPlans);
    expect(shown.get("started")?.fields).toEqual({
      preferredName: "Fictional Newcomer",
      startDate: "2024-01-01",
    });
    expect(shown.get("starting")).toEqual(drafts.get("starting"));
    expect(shown.get("removed")).toEqual(drafts.get("removed"));
  });
});

describe("drafts dated to days a reader doesn't see", () => {
  const today = "2026-06-15";
  const all = {
    futureReorganizations: true,
    managerHistory: true,
    plannedValues: true,
    pastValues: true,
  };
  const changed = (fields: Draft["fields"]): Draft => ({
    action: "changed",
    fields,
    state: "rejected",
    reason: "Fictional reason naming the change",
    sequence: 1,
  });
  const drafts = new Map<string, Draft>([
    ["past line", changed({ managerId: "m", managerFrom: "2026-03-02" })],
    [
      "first line",
      changed({
        managerId: "m",
        managerFrom: "2026-03-02",
        startDate: "2026-03-02",
      }),
    ],
    [
      "past position",
      changed({
        positionId: "p",
        positionFrom: "2026-03-02",
        preferredName: "Fictional Renamed",
      }),
    ],
    [
      "planned position",
      changed({ positionId: "p", positionFrom: "2026-09-01" }),
    ],
    ["today", changed({ isManager: true })],
  ]);

  it("leaves out a past-dated line without past managers, but keeps someone's first", () => {
    const shown = withoutUnseenDays(drafts, () => null, today, {
      ...all,
      managerHistory: false,
    });
    expect(shown.has("past line")).toBe(false);
    expect(shown.get("first line")?.fields).toHaveProperty("managerFrom");
  });

  it("leaves out a past-dated or planned Position without its class, with the draft's reason", () => {
    const shown = withoutUnseenDays(drafts, () => null, today, {
      ...all,
      pastValues: false,
      plannedValues: false,
    });
    expect(shown.get("past position")).toMatchObject({
      fields: { preferredName: "Fictional Renamed" },
      reason: null,
    });
    expect(shown.has("planned position")).toBe(false);
    expect(shown.get("today")?.fields).toEqual({ isManager: true });
  });

  it("keeps every draft for a reader who sees every day", () => {
    expect(withoutUnseenDays(drafts, () => null, today, all)).toEqual(drafts);
  });
});
