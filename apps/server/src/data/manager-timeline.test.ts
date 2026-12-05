// SPDX-License-Identifier: Apache-2.0

// Tests for when a report joined and left a manager's team as a reader sees it, and for grouping
// same-day changes into one line each.

import { describe, expect, it } from "vitest";
import { reportChanges, type TeamChange } from "./manager-timeline.ts";
import { grouped } from "./person-timeline.ts";

const today = "2026-06-15";
const all = { past: true, later: true };
const ana = { id: "ana", name: "Fictional Ana" };
const line = (fromDate: string, managerId: string | null) => ({
  fromDate,
  managerId,
});

const changesOf = (
  lines: ReturnType<typeof line>[],
  { end = null, sees = all }: { end?: string | null; sees?: typeof all } = {},
) =>
  reportChanges("mara", { person: ana, start: "2020-01-06", end }, lines, {
    today,
    sees,
  });

const days = (result: ReturnType<typeof changesOf>) =>
  result.changes.map(({ day, part }) => `${day} ${part}`);

describe("when a report joined and left a manager's team", () => {
  it("joins with a line naming the manager and leaves with the next naming another", () => {
    expect(
      days(
        changesOf([
          line("2020-01-06", "otto"),
          line("2021-03-01", "mara"),
          line("2022-05-02", "otto"),
        ]),
      ),
    ).toEqual(["2021-03-01 added", "2022-05-02 removed"]);
  });

  it("only joins while the report still reports to the manager", () => {
    expect(days(changesOf([line("2021-03-01", "mara")]))).toEqual([
      "2021-03-01 added",
    ]);
  });

  it("counts lines in a row naming the manager as one stay", () => {
    expect(
      days(
        changesOf([
          line("2021-03-01", "mara"),
          line("2021-09-01", "mara"),
          line("2022-05-02", null),
        ]),
      ),
    ).toEqual(["2021-03-01 added", "2022-05-02 removed"]);
  });

  it("leaves on the end date, before a later line, which never takes effect", () => {
    expect(
      days(
        changesOf(
          [
            line("2021-03-01", "mara"),
            line("2024-01-01", "otto"),
            line("2025-01-01", "mara"),
          ],
          { end: "2023-06-30" },
        ),
      ),
    ).toEqual(["2021-03-01 added", "2023-06-30 removed"]);
  });

  it("joins and leaves on one day for a line starting on the end date", () => {
    expect(
      days(changesOf([line("2023-06-30", "mara")], { end: "2023-06-30" })),
    ).toEqual(["2023-06-30 added", "2023-06-30 removed"]);
  });

  it("shows a planned move only to a reader who sees future reorganizations, and says one showed", () => {
    const lines = [line("2021-03-01", "mara"), line("2026-09-01", "otto")];
    const planner = changesOf(lines);
    const pastOnly = changesOf(lines, { sees: { past: true, later: false } });

    expect(days(planner)).toEqual(["2021-03-01 added", "2026-09-01 removed"]);
    expect(planner.planned).toBe(true);
    expect(days(pastOnly)).toEqual(["2021-03-01 added"]);
    expect(pastOnly.planned).toBe(false);
  });

  it("shows no leaving, on an end date or to a planned line, of a stay the reader doesn't see", () => {
    const laterOnly = { past: false, later: true };

    expect(
      days(
        changesOf([line("2021-03-01", "mara"), line("2026-09-01", "otto")], {
          sees: laterOnly,
        }),
      ),
    ).toEqual([]);
    expect(
      days(
        changesOf([line("2021-03-01", "mara")], {
          end: "2023-06-30",
          sees: laterOnly,
        }),
      ),
    ).toEqual([]);
  });
});

describe("same-day changes grouped", () => {
  const change = (
    name: string,
    part: TeamChange["part"],
    team?: string,
  ): TeamChange => ({
    day: "2024-01-01",
    person: { id: name, name },
    part,
    ...(team === undefined ? {} : { team: { id: team, name: team } }),
  });

  it("names the first by name with how many others, those added before those removed", () => {
    expect(
      grouped("reports", [
        change("Cai", "removed"),
        change("Ben", "added"),
        change("Ana", "added"),
      ]).map(({ change: { value, part, others } }) => [value, part, others]),
    ).toEqual([
      [{ id: "Ana", name: "Ana" }, "added", 1],
      [{ id: "Cai", name: "Cai" }, "removed", undefined],
    ]);
  });

  it("keeps each team's members apart, in the teams' order by name", () => {
    expect(
      grouped("members", [
        change("Ana", "added", "Search"),
        change("Ben", "added", "Payments"),
      ]).map(({ change: { team } }) => team?.name),
    ).toEqual(["Payments", "Search"]);
  });
});
