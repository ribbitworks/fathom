// SPDX-License-Identifier: Apache-2.0

// Tests for who a person is shown reporting to, where a drafted line goes, and the days a line can't
// start on.

import { describe, expect, it } from "vitest";
import { draftedLines, lineDayRefusal, shownReporting } from "./reporting.ts";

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

describe("where a drafted line goes among a person's lines", () => {
  const today = "2026-06-15";
  const line = (managerId: string | null, fromDate: string) => ({
    managerId,
    fromDate,
  });
  const placed = (
    lines: { managerId: string | null; fromDate: string }[],
    managerId: string,
    managerFrom: string,
  ) =>
    draftedLines(lines, { managerId, managerFrom }, today).map(
      ({ managerId: manager, fromDate }) => `${String(manager)} ${fromDate}`,
    );

  it.each([
    [
      "takes the place of a line starting the same day",
      [line("a", "2024-01-01"), line("b", "2026-09-01")],
      ["c", "2026-09-01"],
      ["a 2024-01-01", "c 2026-09-01"],
    ],
    [
      "moves a first line that hasn't started, with its start",
      [line("a", "2026-08-01")],
      ["a", "2026-09-01"],
      ["a 2026-09-01"],
    ],
    [
      "follows a started line with one from a later day",
      [line("a", "2024-01-01")],
      ["b", "2026-09-01"],
      ["a 2024-01-01", "b 2026-09-01"],
    ],
    [
      "moves the current line earlier",
      [line("z", "2023-01-01"), line("a", "2024-03-01")],
      ["a", "2024-01-01"],
      ["z 2023-01-01", "a 2024-01-01"],
    ],
    [
      "takes a plan back when the manager before it is named on its day",
      [line("a", "2024-01-01"), line("b", "2026-09-01")],
      ["a", "2026-09-01"],
      ["a 2024-01-01"],
    ],
    [
      "adds nothing for the manager already in force",
      [line("a", "2024-01-01")],
      ["a", "2026-09-01"],
      ["a 2024-01-01"],
    ],
    [
      "drops a later plan the new one comes to repeat",
      [line("a", "2024-01-01"), line("b", "2026-10-01")],
      ["b", "2026-09-01"],
      ["a 2024-01-01", "b 2026-09-01"],
    ],
  ])("%s", (_, lines, [managerId, from], expected) => {
    expect(placed(lines, String(managerId), String(from))).toEqual(expected);
  });
});

describe("the days a line can't start on", () => {
  const today = "2026-06-15";

  it.each([
    [
      "a later day, for a role that may not plan",
      {},
      "2026-07-01",
      false,
      "This role can't plan a change of manager on a later day",
    ],
    [
      "a later day, for a role that may plan",
      {},
      "2026-07-01",
      true,
      undefined,
    ],
    [
      "a first line from the start, for any role",
      { startDate: "2026-07-01" },
      "2026-07-01",
      false,
      undefined,
    ],
    [
      "a day after the person leaves",
      { endDate: "2026-08-31" },
      "2026-09-01",
      true,
      "This person's end date is 2026-08-31. Choose a day by then",
    ],
    [
      "the day the person leaves",
      { endDate: "2026-08-31" },
      "2026-08-31",
      true,
      undefined,
    ],
  ])("refuse %s accordingly", (_, person, from, plansLater, refused) => {
    expect(lineDayRefusal(person, from, today, plansLater)).toBe(refused);
  });
});
