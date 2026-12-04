// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader who doesn't see people's days is told of who joins, leaves or leads a
// feature team later, and for carrying those people into a private change.

import { describe, expect, it } from "vitest";
import {
  askedOfToday,
  datedPart,
  overDated,
  peopleDaysOf,
  withOwnDays,
} from "./feature-team-later.ts";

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

describe("what someone not told of people's days asks of a team", () => {
  const live = { leadId: "ana", members: ["ana", "ben"] };
  // Cal joins later, and Ben leaves and Dee leads later.
  const team = {
    leadId: "dee",
    members: ["ana", "cal", "dee"],
    memberFrom: { cal: "2027-02-01", ben: "2027-02-01" },
    leadFrom: { dee: "2027-02-01" },
  };

  it.each([
    ["adding who leaves later", { add: ["ben", "eve"] }, { add: ["eve"] }],
    ["taking out who joins later", { remove: ["cal"] }, { remove: [] }],
    ["choosing today's lead", { leadId: "ana" }, {}],
  ])("leaves out %s, who is so today", (_, change, asked) => {
    expect(askedOfToday(change, live, team)).toEqual(asked);
  });

  it.each([
    ["adding who joins later", { add: ["cal"] }],
    ["taking out who leaves later", { remove: ["ben"] }],
    ["taking out someone no day is given to", { remove: ["ana"] }],
    ["choosing another lead", { leadId: "ben" }],
    ["renaming it", { name: "New" }],
  ])("keeps %s", (_, change) => {
    expect(askedOfToday(change, live, team)).toEqual(change);
  });

  it("keeps a lead chosen while no later one waits", () => {
    const change = { leadId: "ana" };

    expect(askedOfToday(change, live, { ...live, leadId: "ben" })).toEqual(
      change,
    );
  });
});

describe("taking out someone who leads later, not told of it", () => {
  const live = { leadId: "ana", members: ["ana", "dee"] };
  const team = { ...live, leadId: "dee", leadFrom: { dee: "2027-02-01" } };

  it.each([
    ["leaves today's lead", live, ["dee"], { leadId: "ana" }],
    [
      "leaves none where there is none today",
      { ...live, leadId: null },
      ["dee"],
      { leadId: null },
    ],
    [
      "asks nothing of the lead where today's goes too",
      live,
      ["dee", "ana"],
      {},
    ],
  ])("%s", (_, today, remove, lead) => {
    expect(askedOfToday({ remove }, today, team)).toEqual({ remove, ...lead });
  });

  it.each([
    ["today's lead kept by name", { remove: ["dee"], leadId: "ana" }],
    ["another lead chosen", { remove: ["dee"], leadId: "ben" }],
    [
      "today's lead both taken out and chosen",
      { remove: ["ana"], leadId: "ana" },
    ],
  ])("keeps %s", (_, change) => {
    expect(askedOfToday(change, live, team)).toEqual(change);
  });

  it("asks nothing of the lead where today's leaves later", () => {
    const leaving = {
      ...team,
      members: ["dee"],
      memberFrom: { ana: "2027-02-01" },
    };

    expect(askedOfToday({ remove: ["dee"] }, live, leaving)).toEqual({
      remove: ["dee"],
    });
  });

  it("asks nothing where they also join later", () => {
    const joining = {
      ...team,
      memberFrom: { dee: "2027-02-01" },
    };

    expect(
      askedOfToday({ remove: ["dee"] }, { ...live, members: ["ana"] }, joining),
    ).toEqual({ remove: [] });
  });
});
