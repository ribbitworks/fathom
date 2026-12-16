// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader who doesn't see people's days is told of who leads a feature team
// later, and for carrying that lead into a private change.

import { describe, expect, it } from "vitest";
import {
  askedOfToday,
  datedPart,
  overDated,
  overLaterLead,
  peopleDaysOf,
} from "./feature-team-later.ts";

const later = { dee: "2027-02-01" };

describe("the days kept beside a change to a team", () => {
  it.each([
    ["a lead from a day", {}, { leadFrom: later }, { old: {}, new: later }],
    [
      "a dated lead taken back",
      { leadFrom: later },
      {},
      { old: later, new: {} },
    ],
  ])("are people's, for %s", (_, before, after, peopleDays) => {
    expect(peopleDaysOf("leadId", before, after)).toEqual({ peopleDays });
  });

  it("name who leads until then, where the change knows", () => {
    expect(
      peopleDaysOf("leadId", {}, { leadFrom: later }, { leadId: "ana" }),
    ).toEqual({ peopleDays: { old: {}, new: later, leadUntil: "ana" } });
  });

  it.each([
    ["a lead with no day", "leadId", {}],
    ["a lead's planned hire day", "leadId", { hireLeadFrom: later }],
    ["its name", "name", { leadFrom: later }],
  ])("are none for %s", (_, field, after) => {
    expect(peopleDaysOf(field, {}, after)).toEqual({});
  });
});

describe("what a discard leaves, by someone not told of people's days", () => {
  const live = { name: "Team", leadId: "ana" };

  it.each([
    ["a lead from a day", "dee", { dee: "2027-02-01" }],
    ["no lead from a day", null, { ana: "2027-02-01" }],
  ])("is %s, and nothing else the draft changes", (_, leadId, leadFrom) => {
    expect(
      datedPart(live, { ...live, name: "Renamed", leadId, leadFrom }),
    ).toEqual({ ...live, leadId, leadFrom });
  });

  it("is the live team where the draft changes the lead from today", () => {
    expect(datedPart(live, { ...live, leadId: "ben" })).toEqual(live);
  });

  it("is the live team where the draft gives no days", () => {
    expect(datedPart(live, { ...live, name: "Renamed" })).toEqual(live);
  });
});

describe("a private change over the lead a published draft dates", () => {
  const live = { name: "Old", leadId: "ana" };
  const published = { ...live, leadId: "dee", leadFrom: later };

  it("has a lead its maker chose over the later one lead from today", () => {
    const change = overDated(
      { fields: { leadId: "ben" }, startedFrom: { leadId: "dee" } },
      published,
    );

    expect(change).toEqual({
      fields: { leadId: "ben", leadFrom: undefined },
      startedFrom: { leadId: "dee", leadFrom: later },
    });
  });

  it("begins over today's lead once the draft dating the later one is gone", () => {
    const change = overDated(
      {
        fields: { leadId: "ben" },
        startedFrom: { leadId: "dee", leadFrom: later },
      },
      live,
    );

    expect(change).toEqual({
      fields: { leadId: "ben", leadFrom: undefined },
      startedFrom: { leadId: "ana", leadFrom: undefined },
    });
  });

  it("begins over the later lead where its maker kept the day", () => {
    const change = overDated(
      { fields: { name: "New" }, startedFrom: { leadFrom: later } },
      published,
    );

    expect(change.startedFrom).toEqual({ leadId: "dee", leadFrom: later });
  });

  it.each([
    ["began over today's lead", { leadId: "ana" }, published],
    ["changes no lead", { name: "Old" }, published],
    ["is over a draft dating no lead", { leadId: "ana" }, live],
  ])("is as it was where it %s", (_, startedFrom, team) => {
    const change = { fields: { leadId: "ben" }, startedFrom };

    expect(overDated(change, team)).toBe(change);
  });
});

describe("the team someone not told of people's days changes", () => {
  const before = { name: "Team", leadId: "ana" };
  const published = { ...before, leadId: "dee", leadFrom: later };
  const mine = { ...before, leadId: "ben" };
  const draft = { fields: { leadId: "ben" } };
  const asksToday = { leadId: "ana" };

  it("has the later lead back in place of theirs where they ask for today's", () => {
    expect(
      overLaterLead(asksToday, { before, draft, team: mine }, published),
    ).toEqual({ team: published, was: mine });
  });

  it("is as it was to them where they had chosen none, though the later lead has left", () => {
    const seen = {
      before,
      draft: { fields: published },
      team: { ...before, leadId: null },
    };
    expect(overLaterLead(asksToday, seen, published)).toEqual({
      team: published,
      was: published,
    });
  });

  it.each([
    ["another lead is asked for", { leadId: "cy" }, before, mine, published],
    ["no lead is asked for", { name: "New" }, before, mine, published],
    ["no later lead waits", asksToday, before, mine, before],
    ["no draft is submitted", asksToday, before, mine, undefined],
    ["it isn't live", asksToday, undefined, mine, published],
    ["it is drafted to be removed", asksToday, before, undefined, published],
  ])("is their own where %s", (_, asked, live, team, under) => {
    expect(overLaterLead(asked, { before: live, draft, team }, under)).toEqual({
      team,
      was: team,
    });
  });
});

describe("what someone not told of people's days asks of a team", () => {
  const live = { leadId: "ana" };
  const team = { leadId: "dee", leadFrom: later };

  it("leaves out choosing today's lead, who is so today", () => {
    expect(askedOfToday({ leadId: "ana", name: "New" }, live, team)).toEqual({
      name: "New",
    });
  });

  it.each([
    ["choosing another lead", { leadId: "ben" }],
    ["choosing no lead", { leadId: null }],
    ["renaming it", { name: "New" }],
  ])("keeps %s", (_, change) => {
    expect(askedOfToday(change, live, team)).toEqual(change);
  });

  it("keeps today's lead chosen while no later one waits", () => {
    const change = { leadId: "ana" };

    expect(askedOfToday(change, live, { leadId: "ben" })).toEqual(change);
  });
});
