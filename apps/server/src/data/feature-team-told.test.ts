// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader who doesn't see people's days, or people who haven't started, is told
// of changes to feature teams' leads, and of who made those to their drafts.

import { describe, expect, it } from "vitest";
import {
  changeAsToday,
  fieldsTold,
  teamRowShowsNoOne,
} from "./feature-team-told.ts";

const today = "2027-01-15";
const later = { cal: "2027-02-01" };

describe("a change to a team's lead as it stands today", () => {
  const told = (
    days: Partial<
      NonNullable<Parameters<typeof changeAsToday>[0]["peopleDays"]>
    >,
    { draft = true } = {},
  ) =>
    changeAsToday(
      {
        field: "leadId",
        oldValue: "ana",
        newValue: "cal",
        draft,
        peopleDays: { old: {}, new: later, ...days },
      },
      today,
    );

  it.each([
    ["none for a lead from later", {}, undefined],
    ["none while the lead stays as it is", { leadUntil: "ana" }, undefined],
    [
      "from the lead until then, for one chosen today in its place",
      { old: later, new: {}, leadUntil: "dee" },
      { oldValue: "dee", newValue: "cal", peopleDays: null },
    ],
  ])("is %s", (_, days, change) => {
    expect(told(days)).toEqual(
      change === undefined ? undefined : expect.objectContaining(change),
    );
  });

  it("is as it was made once an approved day has come", () => {
    const change = told({ new: { cal: today } }, { draft: false });

    expect(change).toMatchObject({ oldValue: "ana", newValue: "cal" });
  });

  it("is none for a draft's day, which may yet move, though it has come", () => {
    expect(told({ new: { cal: today } })).toBeUndefined();
  });

  it("is as it was made where it gives no days", () => {
    const change = {
      field: "leadId",
      oldValue: null,
      newValue: "ana",
      draft: true,
      peopleDays: null,
    };

    expect(changeAsToday(change, today)).toBe(change);
  });
});

describe("whether a change to a team's lead shows no one", () => {
  const row = (oldValue: unknown, newValue: unknown, field = "leadId") => ({
    recordType: "feature-team",
    action: "changed" as const,
    field,
    oldValue,
    newValue,
  });

  it("is so where it changes the lead to or from someone hidden, and none", () => {
    expect(teamRowShowsNoOne(row(null, "cal"), new Set(["cal"]))).toBe(true);
  });

  it.each([
    ["it names someone seen", row("ana", "cal"), ["cal"]],
    ["no one is hidden", row(null, "cal"), []],
    ["it changes another field", row(null, "cal", "name"), ["cal"]],
  ])("isn't where %s", (_, change, hidden) => {
    expect(teamRowShowsNoOne(change, new Set(hidden))).toBe(false);
  });

  it("is so where its lead passes from a hire to the hidden person who fills it", () => {
    const fills = new Map([["cal", "hire-1"]]);
    expect(
      teamRowShowsNoOne(row("hire-1", "cal"), new Set(["cal"]), fills),
    ).toBe(true);
  });

  it("is so where it changes the day only someone hidden takes over", () => {
    const days = row(null, { cal: "2027-02-01" }, "leadFrom");
    expect(teamRowShowsNoOne(days, new Set(["cal"]))).toBe(true);
  });

  it("isn't where it changes the day of someone seen", () => {
    const days = row({ cal: "2027-02-01" }, { ana: "2027-03-01" }, "leadFrom");
    expect(teamRowShowsNoOne(days, new Set(["cal"]))).toBe(false);
  });

  it("isn't where its lead passes from another hire to someone hidden who fills one", () => {
    const fills = new Map([["cal", "hire-1"]]);
    expect(
      teamRowShowsNoOne(row("hire-2", "cal"), new Set(["cal"]), fills),
    ).toBe(false);
  });
});

describe("the field a change to a team's draft counts as changing", () => {
  const changeOf = (
    id: number,
    field: string,
    [oldValue, newValue]: readonly unknown[],
    peopleDays: { old: object; new: object } | null = null,
  ) => ({
    id,
    changeSetId: "set",
    recordType: "feature-team",
    recordId: "team",
    action: "changed" as const,
    field,
    oldValue,
    newValue,
    peopleDays: peopleDays as never,
    draft: true,
  });
  const told = (
    made: readonly ReturnType<typeof changeOf>[],
    sight: { seesDays?: boolean; hidden?: string[] } = {},
  ) =>
    Object.fromEntries(
      fieldsTold(made, {
        today,
        seesDays: sight.seesDays ?? false,
        hidden: new Set(sight.hidden),
      }),
    );
  const leadsLater = [
    changeOf(1, "leadId", ["ana", "cal"], { old: {}, new: later }),
    changeOf(2, "leadFrom", [null, later]),
  ];

  it("is none for someone leading later", () => {
    expect(told(leadsLater)).toEqual({ 1: null });
  });

  it("is its lead once a later lead leads from today", () => {
    expect(told([changeOf(3, "leadFrom", [later, null])])).toEqual({
      3: "leadId",
    });
  });

  it("is its own for a later lead replaced by one later still", () => {
    expect(
      told([
        changeOf(3, "leadId", [null, "dee"], {
          old: { ana: "2027-02-01" },
          new: { dee: "2027-03-01" },
        }),
        changeOf(4, "leadFrom", [{ ana: "2027-02-01" }, { dee: "2027-03-01" }]),
      ]),
    ).toEqual({ 3: null });
  });

  it("is none where only someone the reader doesn't see is given a day", () => {
    expect(
      told([changeOf(3, "leadFrom", [null, { dee: "2027-02-01" }])], {
        hidden: ["dee"],
        seesDays: true,
      }),
    ).toEqual({ 3: null });
  });

  it("is its own for a reader who sees the days", () => {
    expect(
      told([...leadsLater, changeOf(3, "leadFrom", [later, null])], {
        seesDays: true,
      }),
    ).toEqual({});
  });
});
