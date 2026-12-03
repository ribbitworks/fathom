// SPDX-License-Identifier: Apache-2.0

// Unit tests for private changes to a team over a draft that stops moving someone from a day of their
// own.

import { describe, expect, it } from "vitest";
import { movesDropped, withMovesDropped } from "./feature-team-dropped.ts";

const joins = (memberId: string) => ({ memberId, member: true });
const leaves = (memberId: string) => ({ memberId, member: false });
const days = (memberId: string) => ({
  memberFrom: { [memberId]: "2099-02-01" },
});

const live = { members: ["ana", "ben"], leadId: "ana" };

// A change once the draft under it is discarded, leaving the team as it is live.
const dropping = <Change extends Parameters<typeof withMovesDropped>[0]>(
  change: Change,
  dropped: Parameters<typeof withMovesDropped>[1],
) => withMovesDropped(change, dropped, { team: live, isLive: true });

describe("the people a team's draft no longer dates", () => {
  const dated = {
    members: ["ana", "later", "today"],
    memberFrom: { later: "2099-02-01", ben: "2099-03-01" },
  };

  it("are those it added or removed from a day, once it's discarded", () => {
    expect(movesDropped(live, dated, live)).toEqual([
      leaves("later"),
      joins("ben"),
    ]);
  });

  it("are none while it still adds and removes them", () => {
    expect(
      movesDropped(live, dated, { ...dated, members: ["ana", "later"] }),
    ).toEqual([]);
  });
});

describe("a private change over a draft that no longer dates someone", () => {
  const started = {
    members: ["ana", "later"],
    memberFrom: { later: "2099-02-01" },
  };

  it("keeps whom its maker added, with their day, and not the person dated", () => {
    const change = {
      fields: {
        members: ["ana", "later", "mine"],
        memberFrom: { later: "2099-02-01", mine: "2099-03-01" },
      },
      startedFrom: started,
    };

    expect(dropping(change, [leaves("later")])).toEqual({
      fields: { members: ["ana", "mine"], memberFrom: { mine: "2099-03-01" } },
      startedFrom: { members: ["ana"], memberFrom: null },
    });
  });

  it("holds no days once none are left", () => {
    const change = {
      fields: { members: ["ana", "later", "mine"], ...days("later") },
      startedFrom: { members: started.members },
    };

    expect(dropping(change, [leaves("later")]).fields).toEqual({
      members: ["ana", "mine"],
    });
  });

  it("puts back someone it had leaving later", () => {
    const change = {
      fields: { members: ["ana", "mine"] },
      startedFrom: { members: ["ana"] },
    };

    expect(dropping(change, [joins("ben")]).fields).toEqual({
      members: ["ana", "ben", "mine"],
    });
  });

  it("keeps someone its maker gave another day, as the maker's own", () => {
    const change = {
      fields: {
        members: ["ana", "later", "mine"],
        memberFrom: { later: "2099-05-01" },
      },
      startedFrom: started,
    };

    expect(dropping(change, [leaves("later")])).toEqual({
      fields: change.fields,
      startedFrom: { members: ["ana"], memberFrom: null },
    });
  });

  it("keeps someone its maker only gave another day, adding them itself", () => {
    const change = {
      fields: { members: ["ana", "later"] },
      startedFrom: { memberFrom: started.memberFrom },
    };

    expect(dropping(change, [leaves("later")])).toEqual({
      fields: { members: ["ana", "later"] },
      startedFrom: { members: ["ana"], memberFrom: null },
    });
  });

  it("drops someone's day where its maker only gave another their own", () => {
    const change = {
      fields: {
        members: ["ana", "later", "other"],
        memberFrom: { later: "2099-02-01" },
      },
      startedFrom: {
        memberFrom: { later: "2099-02-01", other: "2099-02-01" },
      },
    };

    expect(dropping(change, [leaves("later")])).toEqual({
      fields: { members: ["ana", "other"] },
      startedFrom: { memberFrom: { other: "2099-02-01" } },
    });
  });

  it("drops a person though its maker dated a planned hire", () => {
    const change = {
      fields: {
        members: ["ana", "hire", "later"],
        memberFrom: { later: "2099-02-01" },
        hireFrom: { hire: "2099-04-01" },
      },
      startedFrom: { members: ["ana", "later"], hireFrom: null },
    };

    expect(dropping(change, [leaves("later")])).toEqual({
      fields: { members: ["ana", "hire"], hireFrom: { hire: "2099-04-01" } },
      startedFrom: { members: ["ana"], hireFrom: null },
    });
  });

  it.each([
    [
      "and added another",
      {
        fields: { members: ["ana", "later", "mine"], leadId: "later" },
        startedFrom: { members: ["ana", "later"], leadId: "ana" },
      },
      {
        fields: { members: ["ana", "mine"] },
        startedFrom: { members: ["ana"], leadId: "ana" },
      },
    ],
    [
      "alone",
      {
        fields: { members: ["ana", "later"], leadId: "later" },
        startedFrom: { leadId: "ana" },
      },
      { fields: { members: ["ana"] }, startedFrom: { leadId: "ana" } },
    ],
    [
      "from another day than the draft's",
      {
        fields: {
          members: ["ana", "later", "mine"],
          leadId: "later",
          leadFrom: { later: "2099-03-01" },
        },
        startedFrom: {
          members: ["ana", "later"],
          leadFrom: { later: "2099-02-01" },
        },
      },
      {
        fields: { members: ["ana", "mine"] },
        startedFrom: { members: ["ana"], leadFrom: null },
      },
    ],
  ])("puts the lead back where its maker chose them, %s", (_, change, now) => {
    expect(dropping(change, [leaves("later")])).toEqual(now);
  });

  it("takes the lead a draft still there gives, rather than discarding it", () => {
    const change = {
      fields: {
        members: ["ana", "ben", "later"],
        leadId: "later",
        leadFrom: { later: "2099-03-01" },
      },
      startedFrom: { leadId: "ben", leadFrom: null },
    };

    expect(
      withMovesDropped(change, [leaves("later")], {
        team: { ...live, leadId: "ben" },
        isLive: false,
      }),
    ).toEqual({
      fields: { members: ["ana", "ben"], leadId: "ben" },
      startedFrom: { leadId: "ben", leadFrom: null },
    });
  });

  it("holds members left as they are live while a draft is there, so it isn't discarded", () => {
    const change = {
      fields: { members: ["ana", "ben", "later"] },
      startedFrom: { members: ["ana", "later"] },
    };

    expect(
      withMovesDropped(change, [leaves("later")], { team: live, isLive: false })
        .fields,
    ).toEqual({ members: ["ana", "ben"] });
  });

  it("changes no members left as they are live, once the draft is gone", () => {
    const change = {
      fields: { members: ["ana", "ben", "later"] },
      startedFrom: { members: ["ana", "later"] },
    };

    expect(dropping(change, [leaves("later")]).fields).toEqual({});
  });

  it.each([
    ["added them itself", { members: ["ana", "later"] }, { members: ["ana"] }],
    [
      "took them out itself",
      { members: ["ana"] },
      { members: ["ana", "later"] },
    ],
    [
      "only renames the team",
      { name: "New", members: ["ana", "later"] },
      { name: "Old" },
    ],
    ["changes no members", { name: "New" }, { name: "Old" }],
  ])("is as it was where its maker %s", (_, fields, startedFrom) => {
    const change = { fields, startedFrom };

    expect(dropping(change, [leaves("later")])).toBe(change);
  });

  it.each([
    ["discards the draft too", {}],
    ["put them back, and renamed the team", { name: "New" }],
  ])(
    "leaves out no one where it holds no members, as its maker %s",
    (_, fields) => {
      const change = { fields, startedFrom: { members: ["ana"], name: "Old" } };

      expect(dropping(change, [joins("ben")])).toBe(change);
    },
  );
});
