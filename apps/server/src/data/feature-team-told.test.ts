// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader who doesn't see people's days, or people who haven't started, is told
// of changes to feature teams, and of who made those to their drafts.

import { describe, expect, it } from "vitest";
import { changeAsToday, fieldsTold } from "./feature-team-told.ts";

const today = "2027-01-15";
const later = { cal: "2027-02-01" };

describe("a change to a team as it stands today", () => {
  const told = (
    [oldValue, newValue]: readonly unknown[],
    days: Partial<
      NonNullable<Parameters<typeof changeAsToday>[0]["peopleDays"]>
    >,
    { field = "members", draft = false } = {},
  ) =>
    changeAsToday(
      {
        field,
        oldValue,
        newValue,
        draft,
        peopleDays: { old: {}, new: {}, ...days },
      },
      today,
    );

  it.each([
    ["only adds someone later", ["ana"], ["ana", "cal"], { new: later }],
    ["only removes someone later", ["ana", "cal"], ["ana"], { new: later }],
    ["only takes a later join back", ["ana", "cal"], ["ana"], { old: later }],
    ["adds a team whose members all join later", null, ["cal"], { new: later }],
  ])("is none where it %s", (_, before, after, days) => {
    expect(told([before, after], days)).toBeUndefined();
  });

  it.each([
    [
      "without someone joining later",
      ["ana", "cal"],
      ["ana", "ben", "cal"],
      { old: later, new: later },
      ["ana"],
      ["ana", "ben"],
    ],
    [
      "with someone leaving later",
      ["ana"],
      ["ana", "ben"],
      { old: later, new: later },
      ["ana", "cal"],
      ["ana", "ben", "cal"],
    ],
    [
      "as added with those joining today",
      null,
      ["ana", "cal"],
      { new: later },
      null,
      ["ana"],
    ],
    [
      "as removed with those there now",
      ["ana", "cal"],
      null,
      { old: later },
      ["ana"],
      null,
    ],
  ])(
    "is %s, and dates nobody",
    (_, before, after, days, oldValue, newValue) => {
      expect(told([before, after], days)).toMatchObject({
        oldValue,
        newValue,
        peopleDays: null,
      });
    },
  );

  it("is as it was made once an approved day has come", () => {
    const change = told([["ana"], ["ana", "cal"]], { new: { cal: today } });

    expect(change).toMatchObject({ newValue: ["ana", "cal"] });
  });

  it("is none for a draft's day, which may yet move, though it has come", () => {
    const days = { new: { cal: today } };

    expect(
      told([["ana"], ["ana", "cal"]], days, { draft: true }),
    ).toBeUndefined();
  });

  it.each([
    ["none for a lead from later", {}, undefined],
    ["none while the lead stays as it is", { leadUntil: "ana" }, undefined],
    [
      "from the lead until then, for one chosen today in its place",
      { old: later, new: {}, leadUntil: "dee" },
      { oldValue: "dee", newValue: "cal" },
    ],
  ])("is %s", (_, days, change) => {
    const lead = told(
      ["ana", "cal"],
      { new: later, ...days },
      { field: "leadId", draft: true },
    );

    expect(lead).toEqual(
      change === undefined ? undefined : expect.objectContaining(change),
    );
  });

  it("is as it was made where it gives no days", () => {
    const change = {
      field: "members",
      oldValue: [],
      newValue: ["ana"],
      draft: true,
      peopleDays: null,
    };

    expect(changeAsToday(change, today)).toBe(change);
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
  const joinsLater = [
    changeOf(1, "members", [["ana"], ["ana", "cal"]], { old: {}, new: later }),
    changeOf(2, "memberFrom", [null, later]),
  ];
  const joinsToday = [
    { ...changeOf(3, "memberFrom", [later, null]), changeSetId: "next" },
  ];

  it("is none for someone joining later", () => {
    expect(told(joinsLater)).toEqual({ 1: null });
  });

  it("is its members once a later day moves to today", () => {
    expect(told(joinsToday)).toEqual({ 3: "members" });
  });

  it("is its lead once a later lead leads from today", () => {
    expect(told([changeOf(3, "leadFrom", [later, null])])).toEqual({
      3: "leadId",
    });
  });

  it("is its members where one of two later days moves to today", () => {
    const both = { ...later, dee: "2027-02-01" };

    expect(told([changeOf(3, "memberFrom", [both, later])])).toEqual({
      3: "members",
    });
  });

  it("is its own for a later day moved to another", () => {
    const moved = { cal: "2027-03-01" };

    expect(told([changeOf(3, "memberFrom", [later, moved])])).toEqual({});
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
    const both = { ...later, dee: "2027-02-01" };

    expect(
      told([changeOf(3, "memberFrom", [later, both])], { hidden: ["dee"] }),
    ).toEqual({ 3: null });
  });

  it("is none for a later joiner taken out again", () => {
    expect(
      told([
        changeOf(3, "members", [["ana", "cal"], ["ana"]], {
          old: later,
          new: {},
        }),
        changeOf(4, "memberFrom", [later, null]),
      ]),
    ).toEqual({ 3: null });
  });

  it("is its own for a reader who sees the days", () => {
    expect(told([...joinsLater, ...joinsToday], { seesDays: true })).toEqual(
      {},
    );
  });

  it("is none for someone not yet started, whom the reader doesn't see", () => {
    const sight = { hidden: ["cal"] };
    expect(
      told([changeOf(1, "members", [["ana"], ["ana", "cal"]])], sight),
    ).toEqual({ 1: null });
    expect(told(joinsToday, sight)).toEqual({ 3: null });
    expect(
      told([changeOf(2, "memberFrom", [null, later])], {
        ...sight,
        seesDays: true,
      }),
    ).toEqual({ 2: null });
  });
});
