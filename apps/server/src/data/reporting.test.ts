// SPDX-License-Identifier: Apache-2.0

// Tests for who a person is shown reporting to.

import { describe, expect, it } from "vitest";
import { shownReporting } from "./reporting.ts";

describe("who a person is shown reporting to", () => {
  const today = "2026-06-15";
  const manager = { preferredName: "Fictional Manager", teamName: "Quay" };
  const everyone = new Map([["manager", manager]]);
  const shownTo = (seesPersonal: boolean, managerFrom: string) => {
    const person = { managerId: "manager", managerFrom };
    return shownReporting(person, person, {
      everyone,
      live: everyone,
      seesPersonal,
      today,
    });
  };

  it.each([
    ["before their line starts", "2026-06-16", null, null],
    ["from the day it starts", "2026-06-15", "Fictional Manager", "Quay"],
  ])("is for a reader of General details, %s", (_, managerFrom, name, team) => {
    const shown = shownTo(false, managerFrom);
    expect(shown.manager?.preferredName ?? null).toBe(name);
    expect(shown.team).toBe(team);
  });

  it("is a manager to come, for a reader who sees Personal details", () => {
    expect(shownTo(true, "2026-06-16")).toMatchObject({
      manager: { preferredName: "Fictional Manager" },
      managerFrom: "2026-06-16",
    });
  });
});
