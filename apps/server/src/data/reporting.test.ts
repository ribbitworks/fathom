// SPDX-License-Identifier: Apache-2.0

// Tests for who a person is shown reporting to, where a drafted line goes, the days a line can't
// start on, the lines refused before any manager is read, and the loops a line would close.

import type { Reader } from "@fathom/db";
import { describe, expect, it } from "vitest";
import {
  checkLine,
  closesLoop,
  draftedLines,
  type LineRow,
  lineDayRefusal,
  shownReporting,
} from "./reporting.ts";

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
      "This role can't change manager on a later day.",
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
      "Changes to this person cannot be made after Aug 31, 2026, their end date.",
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

describe("the lines refused before any manager is read", () => {
  const today = "2026-06-15";
  const line = (managerId: string, fromDate: string): LineRow => ({
    id: `${managerId} ${fromDate}`,
    personId: "p",
    managerId,
    fromDate,
  });
  const lines = [line("a", "2026-01-01"), line("b", "2026-03-01")];
  // Nothing here reads, since each line is refused before its manager is looked up.
  const reader = {} as Reader;

  it.each([
    [
      "a line before the person starts",
      { startDate: "2026-02-01", managerId: "c", managerFrom: "2026-01-15" },
      "Changes to this person cannot be made before Feb 1, 2026, their start date.",
    ],
    [
      "a new manager before the line now in force",
      { managerId: "c", managerFrom: "2026-02-01" },
      "Changes to manager cannot be made before Mar 1, 2026.",
    ],
    [
      "the line now in force moved to or before the one before it",
      { managerId: "b", managerFrom: "2026-01-01" },
      "Changes to manager cannot be made before Jan 2, 2026.",
    ],
  ])("refuse %s", async (_, person, refused) => {
    await expect(
      checkLine(reader, "p", person, lines, today, {
        editor: undefined,
        plansLater: true,
      }),
    ).rejects.toThrow(refused);
  });
});

describe("the loops a wanted line would close", () => {
  const today = "2026-06-15";
  const line = (managerId: string | null, fromDate: string) => ({
    managerId,
    fromDate,
  });

  it.each([
    ["while the manager still reports to them", "2025-01-01", true],
    ["once the manager no longer does", "2025-07-01", false],
  ])("finds a loop on any day from the line's start, %s", (_, from, loops) => {
    // Given the middle reporting to the top, then to someone else from June 2025
    const seen = new Map([
      ["middle", [line("top", "2024-01-01"), line("later", "2025-06-01")]],
    ]);

    // Then the top reporting to the middle closes a loop until June
    expect(
      closesLoop(seen, [], { id: "top", managerId: "middle", from }, today),
    ).toBe(loops);
  });

  it("counts a draft that only moves a line's date", () => {
    // Given the report under the manager until a line with no manager, which a draft moves to September
    const live = [line("manager", "2024-03-01"), line(null, "2025-01-01")];
    const seen = new Map([
      ["report", draftedLines(live, { managerFrom: "2025-09-01" }, today)],
    ]);

    // Then the manager reporting to the report from June closes a loop
    const wanted = { id: "manager", managerId: "report", from: "2025-06-01" };
    expect(closesLoop(seen, [], wanted, today)).toBe(true);
  });

  it("counts a draft that changes only the manager, keeping the line's date", () => {
    // Given both under the top, and the first drafted to the second from the same day
    const second = [line("top", "2024-01-01")];
    const seen = new Map([
      [
        "first",
        draftedLines(
          [line("top", "2024-01-01")],
          { managerId: "second" },
          today,
        ),
      ],
      ["second", second],
    ]);

    // Then the second reporting to the first closes a loop
    const wanted = { id: "second", managerId: "first", from: "2024-02-01" };
    expect(closesLoop(seen, second, wanted, today)).toBe(true);
  });

  it("finds a loop in the gap left when a line moves later", () => {
    // Given the manager under the report until September, and the report under the manager from October
    const own = [line("report", "2025-06-01"), line(null, "2025-09-01")];
    const seen = new Map([
      ["manager", own],
      ["report", [line("manager", "2025-10-01")]],
    ]);

    // Then moving the manager's line with no manager to November puts their line to the report back
    // in force for October
    const wanted = { id: "manager", managerId: null, from: "2025-11-01" };
    expect(closesLoop(seen, own, wanted, today)).toBe(true);
  });
});
