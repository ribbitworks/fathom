// SPDX-License-Identifier: Apache-2.0

// Unit tests for private changes once an approval makes the published draft under them live.

import { describe, expect, it } from "vitest";
import { onceAdded, onceDated, oncePutBack } from "./private-approved.ts";
import { leeds, lisbon, porto, privateChange } from "./test-private-changes.ts";

describe("a private change to a record whose addition is approved", () => {
  it("becomes a change of its own fields to the live record", () => {
    const row = privateChange(
      { preferredName: "Kai Lindqvist", site: lisbon },
      { site: leeds },
      "created",
    );

    expect(onceAdded(row)).toEqual({
      ...row,
      action: "changed",
      fields: { site: lisbon },
    });
  });

  it("empties a field of its own it left out, as nothing or no choices", () => {
    const row = privateChange(
      { preferredName: "Kai Lindqvist" },
      { team: "team-a", "value:site": [leeds] },
      "created",
    );

    expect(onceAdded(row).fields).toEqual({ team: null, "value:site": [] });
  });

  it("becomes the live record's removal where it took the addition back", () => {
    const row = privateChange({}, { site: leeds });

    expect(onceAdded(row)).toEqual({ ...row, action: "deleted", fields: {} });
  });

  it.each([
    ["an addition naming no field of its own", {}, "created"],
    ["a removal", { site: leeds }, "deleted"],
  ])("is as it was for %s", (_, startedFrom, action) => {
    const row = privateChange({ site: lisbon }, startedFrom, action);

    expect(onceAdded(row)).toBe(row);
  });
});

describe("a private change putting values back as they were live", () => {
  const approved = (field: string, oldValue: unknown) => ({ field, oldValue });

  it("holds them once the draft is approved", () => {
    const row = privateChange(
      { preferredName: "Fictional Renamed" },
      { preferredName: "Kai Lindqvist", site: porto, "value:band": ["b1"] },
    );

    expect(
      oncePutBack(row, [
        approved("preferredName", "Kai"),
        approved("site", leeds),
        approved("value:band", null),
        approved("team", "team-a"),
      ]).fields,
    ).toEqual({
      preferredName: "Fictional Renamed",
      site: leeds,
      "value:band": [],
    });
  });

  it("holds what was live before a field an approval changes twice", () => {
    const row = privateChange({}, { members: ["hire", "kai"] });

    expect(
      oncePutBack(row, [
        approved("members", ["hire"]),
        approved("members", ["hire", "kai"]),
      ]).fields,
    ).toEqual({ members: ["hire"] });
  });

  it.each([
    ["a removal", "deleted", "site"],
    ["a day, which follows what it goes with", "changed", "managerFrom"],
  ])("is as it was for %s", (_, action, field) => {
    const row = privateChange({}, { [field]: porto }, action);

    expect(oncePutBack(row, [approved(field, leeds)])).toBe(row);
  });
});

describe("a private change to a team's members once a draft dating others is approved", () => {
  const live = { name: "Fictional Team", members: ["ana"] };
  const approved = [{ field: "members", newValue: ["ana", "later"] }];
  const started = { members: ["ana", "later"] };

  it("keeps who its maker added, with their day, over the members live", () => {
    const row = privateChange(
      {
        members: ["ana", "later", "mine"],
        memberFrom: { later: "2099-02-01", mine: "2099-03-01" },
      },
      { ...started, memberFrom: { later: "2099-02-01" } },
    );

    expect(onceDated(row, approved, live)).toMatchObject({
      fields: {
        members: ["ana", "mine"],
        memberFrom: { mine: "2099-03-01" },
      },
      startedFrom: { members: ["ana"], memberFrom: null },
    });
  });

  it("keeps who its maker removed, and no one else's day", () => {
    const row = privateChange(
      { members: ["later"], memberFrom: { later: "2099-02-01" } },
      started,
    );

    expect(onceDated(row, approved, live).fields).toEqual({ members: [] });
  });

  it("changes no members where it only took out someone joining later", () => {
    const row = privateChange({ members: ["ana"] }, started);

    expect(onceDated(row, approved, live).fields).toEqual({});
  });

  it.each([
    ["began over other members", { members: ["ana"] }, "changed", live],
    ["removes the team", started, "deleted", live],
    ["is to a team no longer there", started, "changed", undefined],
  ] as const)("is as it was where it %s", (_, startedFrom, action, team) => {
    const row = privateChange({ members: ["mine"] }, startedFrom, action);

    expect(onceDated(row, approved, team)).toBe(row);
  });
});
