// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader who doesn't see people's days is told of who joins, leaves or leads a
// feature team later, and for carrying those people into a private change.

import { describe, expect, it } from "vitest";
import {
  changeAsToday,
  datedPart,
  overDated,
  peopleDaysOf,
  withOwnDays,
} from "./feature-team-later.ts";

const today = "2027-01-15";
const later = { cal: "2027-02-01" };

describe("the days kept beside a change to a team", () => {
  it.each([
    [
      "members, someone joining",
      "members",
      {},
      { memberFrom: later },
      { old: {}, new: later },
    ],
    [
      "members, a join taken back",
      "members",
      { memberFrom: later },
      undefined,
      { old: later, new: {} },
    ],
    ["lead", "leadId", {}, { leadFrom: later }, { old: {}, new: later }],
  ])("are people's, for its %s", (_, field, before, after, peopleDays) => {
    expect(peopleDaysOf(field, before, after)).toEqual({ peopleDays });
  });

  it("name who leads until then, where the change knows", () => {
    expect(
      peopleDaysOf("leadId", {}, { leadFrom: later }, { leadId: "ana" }),
    ).toEqual({ peopleDays: { old: {}, new: later, leadUntil: "ana" } });
  });

  it.each([
    ["members, with no days", "members", {}],
    ["members, only a planned hire's", "members", { hireFrom: later }],
    ["name", "name", { memberFrom: later }],
  ])("are none for its %s", (_, field, after) => {
    expect(peopleDaysOf(field, {}, after)).toEqual({});
  });
});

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

describe("what a discard leaves, by someone not told of people's days", () => {
  const live = { name: "Team", members: ["ana", "ben"], leadId: "ana" };

  it("is who the draft moves from a day, and nothing else it changes", () => {
    const team = {
      name: "Renamed",
      members: ["ana", "cal", "today"],
      leadId: "today",
      memberFrom: { cal: "2027-02-01", ben: "2027-03-01" },
    };

    expect(datedPart(live, team)).toEqual({
      ...live,
      members: ["ana", "cal"],
      memberFrom: team.memberFrom,
    });
  });

  it.each([
    ["a lead from a day", "ben", { ben: "2027-02-01" }],
    ["no lead from a day", null, { ana: "2027-02-01" }],
  ])("is %s", (_, leadId, leadFrom) => {
    expect(datedPart(live, { ...live, leadId, leadFrom })).toEqual({
      ...live,
      leadId,
      leadFrom,
    });
  });

  it("is no lead who would be on the team only by what is discarded", () => {
    const team = {
      ...live,
      members: ["ana", "ben", "today"],
      leadId: "today",
      leadFrom: { today: "2027-02-01" },
    };

    expect(datedPart(live, team)).toEqual(live);
  });

  it("is the live team where the draft gives no days", () => {
    expect(datedPart(live, { ...live, name: "Renamed" })).toEqual(live);
  });
});

describe("a team's own days", () => {
  it("are those of the people it moves from the live team", () => {
    const team = {
      members: ["ana", "cal"],
      memberFrom: { cal: "2027-02-01", dee: "2027-03-01" },
    };

    expect(withOwnDays(team, { members: ["ana"] }).memberFrom).toEqual(later);
    expect(withOwnDays(team, team).memberFrom).toBeNull();
  });
});

describe("a private change over those a published draft dates", () => {
  // Cal joins and Ben leaves later.
  const live = { members: ["ana", "ben"], leadId: "ana" };
  const published = {
    ...live,
    members: ["ana", "cal"],
    memberFrom: { cal: "2027-02-01", ben: "2027-03-01" },
  };
  const over = (
    fields: Record<string, unknown>,
    startedFrom: Record<string, unknown>,
    team: Record<string, unknown> = published,
  ) => overDated({ fields, startedFrom }, team, live);

  it.each([
    [
      "has them as the draft does, where its maker left them alone",
      [{ members: ["ana", "ben", "mine"] }, { members: live.members }],
      { members: ["ana", "cal", "mine"], memberFrom: published.memberFrom },
    ],
    [
      "has someone its maker added join today",
      [{ members: ["ana", "ben", "cal", "mine"] }, { members: live.members }],
      { members: ["ana", "cal", "mine"], memberFrom: { ben: "2027-03-01" } },
    ],
    [
      "keeps someone leaving later whom its maker chose as lead",
      [{ leadId: "ben" }, { leadId: "ana" }],
      {
        leadId: "ben",
        members: ["ana", "ben", "cal"],
        memberFrom: { cal: "2027-02-01" },
      },
    ],
    [
      "takes someone out where it puts the members back as they are live",
      [{}, { members: ["ana", "ben", "dan"] }],
      { members: ["ana", "cal"], memberFrom: published.memberFrom },
    ],
    [
      "keeps someone joining today whom its maker dated so before",
      [
        { members: ["ana", "cal"] },
        { memberFrom: { cal: "2027-02-01", ben: "2027-03-01" } },
      ],
      { members: ["ana", "cal"] },
    ],
  ] as const)("%s", (_, [fields, startedFrom], now) => {
    const change = over(fields, startedFrom);

    expect(change.fields).toEqual(now);
    // It began over who joins and leaves later, as the draft has them.
    expect(change.startedFrom).toMatchObject({
      members: expect.not.arrayContaining(["ben"]) as string[],
      memberFrom: published.memberFrom,
    });
    expect(change.startedFrom.members).toContain("cal");
  });

  it("has no lead where its maker took out both the later one and the lead there is", () => {
    const leading = {
      ...live,
      leadId: "ben",
      leadFrom: { ben: "2027-02-01" },
    };

    expect(
      over({ members: ["cal"] }, { members: live.members }, leading).fields,
    ).toMatchObject({ members: ["cal"], leadId: null });
  });

  it("has no lead from later whom its maker took out, but the lead there is", () => {
    const leading = {
      ...live,
      leadId: "ben",
      leadFrom: { ben: "2027-02-01" },
    };

    expect(
      over({ members: ["ana"] }, { members: live.members }, leading),
    ).toMatchObject({
      fields: { members: ["ana"], leadId: "ana" },
      startedFrom: { leadId: "ben", leadFrom: leading.leadFrom },
    });
  });

  it.each([
    [
      "began over them",
      { members: ["ana", "cal", "mine"] },
      { members: ["ana", "cal"] },
    ],
    ["changes neither members nor lead", { name: "New" }, { name: "Old" }],
  ])("is as it was where it %s", (_, fields, startedFrom) => {
    const change = { fields, startedFrom };

    expect(overDated(change, published, live)).toBe(change);
  });
});
