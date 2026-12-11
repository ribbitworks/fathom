// SPDX-License-Identifier: Apache-2.0

// Tests for a person's Next change: the next day after the day shown on their timeline, live and as
// their draft makes it, and what reading it reveals.

import type {
  TimelineChange,
  TimelineDay,
  TimelineField,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { nextChangeOf } from "./next-change.ts";

const today = "2026-12-06";
const reading = { today, plannedReports: false };

const mark = { state: "waiting" as const, unpublished: false };

const change = (field: TimelineField): TimelineChange => ({ field });
const added = (field: TimelineField): TimelineChange => ({
  field,
  draft: mark,
});
const removed = (field: TimelineField): TimelineChange => ({
  field,
  draft: { ...mark, removed: true },
});

const on = (day: string, ...changes: TimelineChange[]): TimelineDay => ({
  day,
  changes,
});

describe("a person's Next change", () => {
  const days = [
    on("2020-01-06", change("start"), change("position")),
    on("2027-03-01", change("manager")),
    on("2027-06-30", change("end")),
  ];

  it("is the first day after the day shown, or none", () => {
    expect(nextChangeOf(days, today, reading)).toMatchObject({
      live: "2027-03-01",
      drafted: "2027-03-01",
      moved: undefined,
      by: undefined,
    });
    expect(nextChangeOf(days, "2027-03-01", reading).live).toBe("2027-06-30");
    expect(nextChangeOf(days, "2027-06-30", reading)).toMatchObject({
      live: undefined,
      drafted: undefined,
    });
  });

  it("is a day a draft adds before the live one, credited to its field", () => {
    expect(
      nextChangeOf(
        [on("2027-01-04", added("position")), ...days.slice(1)],
        today,
        reading,
      ),
    ).toMatchObject({
      live: "2027-03-01",
      drafted: "2027-01-04",
      moved: { day: "2027-01-04", change: added("position") },
      by: "positionId",
    });
  });

  it("is the next live day once a draft takes the first away", () => {
    expect(
      nextChangeOf(
        [
          days[0] as TimelineDay,
          on("2027-03-01", removed("manager")),
          days[2] as TimelineDay,
        ],
        today,
        reading,
      ),
    ).toMatchObject({
      live: "2027-03-01",
      drafted: "2027-06-30",
      moved: { day: "2027-03-01", change: removed("manager") },
      by: "managerId",
    });
  });

  it("keeps a day the draft leaves another change on", () => {
    expect(
      nextChangeOf(
        [on("2027-03-01", removed("manager"), change("position"))],
        today,
        reading,
      ),
    ).toMatchObject({
      live: "2027-03-01",
      drafted: "2027-03-01",
      by: undefined,
    });
  });

  it("credits no field for a change a person's draft can't make", () => {
    expect(
      nextChangeOf([on("2027-03-01", added("reports"))], today, reading),
    ).toMatchObject({ live: undefined, drafted: "2027-03-01", by: undefined });
  });

  it("reveals the planned reorganization, planned values or hire filled it comes from", () => {
    const revealed = (
      day: TimelineDay,
      shownDay = today,
      plannedReports = false,
    ) => [
      ...nextChangeOf([day], shownDay, { today, plannedReports })
        .revealedDrafted,
    ];
    expect(revealed(on("2027-03-01", change("manager")))).toEqual([
      "reorganizations",
    ]);
    expect(revealed(on("2027-03-01", change("hasReports")))).toEqual([
      "plannedValues",
    ]);
    expect(
      revealed(on("2027-03-01", change("filled"), change("start"))),
    ).toEqual(["hiringPlan"]);
    expect(
      revealed(on("2027-03-01", change("start"), change("position"))),
    ).toEqual([]);
    expect(revealed(on("2027-03-01", change("end")))).toEqual([]);
    expect(
      revealed(on("2026-11-01", change("position")), "2026-10-01"),
    ).toEqual([]);
  });

  it("reveals a planned column value as planned values, credited to the column's value", () => {
    const desk = { id: "f1", name: "Fictional Desk" };
    const found = nextChangeOf(
      [{ day: "2027-01-04", changes: [{ ...added("column"), column: desk }] }],
      today,
      reading,
    );

    expect(found.by).toBe("value:f1");
    expect([...found.revealedDrafted]).toEqual(["plannedValues"]);
  });

  it("reveals a report's change as a reorganization only where their reports include a planned move", () => {
    const revealed = (plannedReports: boolean) => [
      ...nextChangeOf(
        [on("2027-03-01", change("start"), change("reports"))],
        today,
        { today, plannedReports },
      ).revealedDrafted,
    ];
    expect(revealed(false)).toEqual([]);
    expect(revealed(true)).toEqual(["reorganizations"]);
  });

  it("reveals what the live day and the drafted day each come from", () => {
    const next = nextChangeOf(
      [
        on("2027-03-01", removed("manager")),
        on("2027-06-30", added("hasReports")),
      ],
      today,
      reading,
    );
    expect([...next.revealedLive]).toEqual(["reorganizations"]);
    expect([...next.revealedDrafted]).toEqual(["plannedValues"]);
  });
});
