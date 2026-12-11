// SPDX-License-Identifier: Apache-2.0

// Tests for building a person's timeline from its sources: its days and their changes in order, a
// change shared with others, leaving, the days someone led a team, and dated values with which of
// them a reader sees.

import { describe, expect, it } from "vitest";
import {
  leadingDays,
  datedChanges,
  noDatedValues,
  seenLines,
  type TimelineSources,
  timelineDays,
} from "./person-timeline.ts";

const team = { id: "t1", name: "Fictional Search" };
const ana = { id: "m1", name: "Fictional Ana" };
const ben = { id: "m2", name: "Fictional Ben" };

const sources = (more: Partial<TimelineSources> = {}): TimelineSources => ({
  start: null,
  end: null,
  fills: [],
  lines: [],
  memberships: [],
  leads: [],
  positions: noDatedValues,
  managerMarks: noDatedValues,
  ...more,
});

describe("a person's timeline days", () => {
  it("lists each day once, earliest first, its changes in the order a day lists them", () => {
    const days = timelineDays(
      sources({
        start: "2025-02-03",
        fills: [{ day: "2024-12-09", hire: { id: "h1", name: "HIRE-42" } }],
        lines: [{ fromDate: "2025-02-03", manager: ana, others: 3 }],
        memberships: [{ fromDate: "2025-02-03", team, member: true }],
      }),
    );

    expect(days).toEqual([
      {
        day: "2024-12-09",
        changes: [{ field: "filled", value: { id: "h1", name: "HIRE-42" } }],
      },
      {
        day: "2025-02-03",
        changes: [
          { field: "start" },
          { field: "manager", value: ana },
          { field: "featureTeams", value: team, part: "added" },
        ],
      },
    ]);
  });

  it("gives a new manager what it changed from, with the others given the same, and none for no manager", () => {
    const days = timelineDays(
      sources({
        lines: [
          { fromDate: "2025-02-03", manager: ana, others: 0 },
          { fromDate: "2026-07-01", manager: ben, others: 11 },
          { fromDate: "2026-09-01", manager: null, others: 0 },
        ],
      }),
    );

    expect(days.map(({ changes }) => changes)).toEqual([
      [{ field: "manager", value: ana }],
      [{ field: "manager", value: ben, was: ana, others: 11 }],
      [{ field: "manager", value: null, was: ben }],
    ]);
  });

  it("lists End alone on the day someone leaves, not the teams and leads ending with them", () => {
    const days = timelineDays(
      sources({
        start: "2019-04-01",
        end: "2027-01-29",
        memberships: [
          { fromDate: "2019-04-01", team, member: true },
          { fromDate: "2027-01-29", team, member: false },
        ],
        leads: [
          { fromDate: "2026-03-02", team, leads: true },
          { fromDate: "2027-01-30", team, leads: false },
        ],
      }),
    );

    expect(days.at(-1)).toEqual({
      day: "2027-01-29",
      changes: [{ field: "end" }],
    });
    expect(days).toHaveLength(3);
  });

  it("lists a team left and a lead stopped before someone leaves", () => {
    const days = timelineDays(
      sources({
        end: "2027-01-29",
        memberships: [{ fromDate: "2026-03-02", team, member: false }],
        leads: [{ fromDate: "2026-03-02", team, leads: false }],
      }),
    );

    expect(days[0]?.changes).toEqual([
      { field: "featureTeams", value: team, part: "removed" },
      { field: "leads", value: team, part: "removed" },
    ]);
  });
});

describe("the days someone began and stopped leading a team", () => {
  const member = (fromDate: string, isMember = true) => ({
    member: isMember,
    fromDate,
  });

  it("begins with a record naming them and stops with the team's next, skipping records that change nothing for them", () => {
    expect(
      leadingDays(
        "p1",
        [
          { leadId: "p3", fromDate: "2027-02-01" },
          { leadId: "p2", fromDate: "2024-01-01" },
          { leadId: "p1", fromDate: "2026-03-02" },
          { leadId: null, fromDate: "2027-01-04" },
        ],
        [member("2020-01-01")],
      ),
    ).toEqual([
      { fromDate: "2026-03-02", leads: true },
      { fromDate: "2027-01-04", leads: false },
    ]);
  });

  it("counts a lead only while a member, as a team's lead is read on any day", () => {
    expect(
      leadingDays(
        "p1",
        [{ leadId: "p1", fromDate: "2026-01-05" }],
        [member("2026-09-14", false), member("2026-03-02")],
      ),
    ).toEqual([
      { fromDate: "2026-03-02", leads: true },
      { fromDate: "2026-09-14", leads: false },
    ]);
  });
});

describe("the reporting lines a reader sees", () => {
  const lines = [
    { fromDate: "2021-01-04" },
    { fromDate: "2025-06-01" },
    { fromDate: "2099-01-01" },
  ];

  it("are those until today with Past managers, and those from a later day with Future reorganizations", () => {
    expect(
      seenLines(
        lines,
        { today: "2025-06-01", start: null },
        { past: true, later: true },
      ),
    ).toEqual(lines);
    expect(
      seenLines(
        lines,
        { today: "2025-06-01", start: null },
        { past: true, later: false },
      ),
    ).toEqual(lines.slice(0, 2));
    expect(
      seenLines(
        lines,
        { today: "2025-06-01", start: null },
        { past: false, later: true },
      ),
    ).toEqual(lines.slice(2));
  });

  it("counts a first line from a later start with Past managers, as it's no planned reorganization", () => {
    expect(
      seenLines(
        [{ fromDate: "2099-01-01" }],
        { today: "2025-06-01", start: "2099-01-01" },
        { past: true, later: false },
      ),
    ).toEqual([{ fromDate: "2099-01-01" }]);
  });
});

const engineer = { id: "c1", name: "Fictional Engineer" };
const lead = { id: "c2", name: "Fictional Lead" };
const today = "2026-06-15";
const seesAll = { current: true, past: true, planned: true };

describe("a person's dated values on their timeline", () => {
  it("shows the position in force on the start day, then each change with what it changed from", () => {
    const days = timelineDays(
      sources({
        start: "2025-02-03",
        lines: [{ fromDate: "2025-02-03", manager: ana, others: 0 }],
        positions: {
          values: [
            { fromDate: null, value: engineer },
            { fromDate: "2026-03-01", value: lead },
            // A value kept as it was is no change.
            { fromDate: "2026-09-01", value: lead },
          ],
          today,
          sees: seesAll,
        },
      }),
    );

    expect(days).toEqual([
      {
        day: "2025-02-03",
        changes: [
          { field: "start" },
          { field: "position", value: engineer },
          { field: "manager", value: ana },
        ],
      },
      {
        day: "2026-03-01",
        changes: [{ field: "position", value: lead, was: engineer }],
      },
    ]);
  });

  it("shows a change of Has reports, but not its first value, nor a first position with no start to show on", () => {
    const days = timelineDays(
      sources({
        positions: {
          values: [{ fromDate: null, value: engineer }],
          today,
          sees: seesAll,
        },
        managerMarks: {
          values: [
            { fromDate: null, value: false },
            { fromDate: "2026-03-01", value: true },
          ],
          today,
          sees: seesAll,
        },
      }),
    );

    expect(days).toEqual([
      {
        day: "2026-03-01",
        changes: [{ field: "hasReports", value: true, was: false }],
      },
    ]);
  });
});

describe("a column that changes over time on a timeline", () => {
  const desk = { id: "f1", name: "Fictional Desk" };
  const held = (text: string) => ({ texts: { f1: text }, links: {} });

  it("shows the value on the start day, then each change, an emptied one as none, after Position", () => {
    const days = timelineDays(
      sources({
        start: "2025-02-03",
        positions: {
          values: [
            { fromDate: null, value: engineer },
            { fromDate: "2026-03-01", value: lead },
          ],
          today,
          sees: seesAll,
        },
        columns: [
          {
            column: desk,
            source: {
              values: [
                { fromDate: null, value: held("Harbour 4") },
                { fromDate: "2026-03-01", value: held("North 2") },
                // A value kept as it was is no change.
                { fromDate: "2026-05-04", value: held("North 2") },
                { fromDate: "2026-09-01", value: null },
              ],
              today,
              sees: seesAll,
            },
          },
        ],
      }),
    );

    expect(days).toEqual([
      {
        day: "2025-02-03",
        changes: [
          { field: "start" },
          { field: "position", value: engineer },
          { field: "column", column: desk, columnValue: held("Harbour 4") },
        ],
      },
      {
        day: "2026-03-01",
        changes: [
          { field: "position", value: lead, was: engineer },
          {
            field: "column",
            column: desk,
            columnValue: held("North 2"),
            columnWas: held("Harbour 4"),
          },
        ],
      },
      {
        day: "2026-09-01",
        changes: [
          {
            field: "column",
            column: desk,
            columnValue: null,
            columnWas: held("North 2"),
          },
        ],
      },
    ]);
  });

  it("leaves out a planned change for a reader who doesn't see planned values", () => {
    const days = timelineDays(
      sources({
        columns: [
          {
            column: desk,
            source: {
              values: [
                { fromDate: null, value: held("Harbour 4") },
                { fromDate: "2026-09-01", value: held("North 2") },
              ],
              today,
              sees: { current: true, past: true, planned: false },
            },
          },
        ],
      }),
    );

    expect(days).toEqual([]);
  });
});

describe("a dated detail's changes", () => {
  const changesOf = (
    values: { fromDate: string | null; value: typeof engineer }[],
    start: string | null,
    sees = seesAll,
  ) =>
    datedChanges("position", { values, today, sees }, start, {
      showsFirst: true,
    });

  it("gives someone not yet started the position they start with, with no change before it", () => {
    expect(
      changesOf(
        [
          { fromDate: null, value: engineer },
          { fromDate: today, value: lead },
        ],
        "2026-09-01",
      ),
    ).toEqual([
      { day: "2026-09-01", change: { field: "position", value: lead } },
    ]);
  });

  it("shows a change made on the start day as the position started with, once", () => {
    expect(
      changesOf(
        [
          { fromDate: null, value: engineer },
          { fromDate: "2025-02-03", value: lead },
        ],
        "2025-02-03",
      ),
    ).toEqual([
      { day: "2025-02-03", change: { field: "position", value: lead } },
    ]);
  });

  it("shows today's value as a change only to those who see what it changed from", () => {
    const values = [
      { fromDate: null, value: engineer },
      { fromDate: "2026-03-01", value: lead },
      { fromDate: "2027-01-01", value: engineer },
    ];
    expect(
      changesOf(values, "2025-02-03", {
        current: true,
        past: false,
        planned: false,
      }),
    ).toEqual([]);
    expect(
      changesOf(values, null, { current: true, past: true, planned: false }),
    ).toEqual([
      {
        day: "2026-03-01",
        change: { field: "position", value: lead, was: engineer },
      },
    ]);
  });

  it("shows a planned change only to those who see planned values, and the start value at its own class", () => {
    const values = [
      { fromDate: null, value: engineer },
      { fromDate: "2027-01-01", value: lead },
    ];
    expect(
      changesOf(values, "2025-02-03", {
        current: true,
        past: false,
        planned: false,
      }),
    ).toEqual([
      { day: "2025-02-03", change: { field: "position", value: engineer } },
    ]);
    expect(
      changesOf(values, null, { current: false, past: false, planned: true }),
    ).toEqual([
      {
        day: "2027-01-01",
        change: { field: "position", value: lead, was: engineer },
      },
    ]);
  });
});
