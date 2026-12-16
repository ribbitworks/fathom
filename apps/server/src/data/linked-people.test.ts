// SPDX-License-Identifier: Apache-2.0

// Unit tests for the people linked by Record columns whom a role doesn't see: left out of the values
// and drafts it is sent, and kept when it saves one.

import { describe, expect, it } from "vitest";
import type { Draft, Recorded } from "./draft-records.ts";
import {
  changesOnlyHidden,
  linksMerged,
  linksSaved,
  losesHidden,
  recordsShown,
  sightOfDraft,
  sightToDecide,
} from "./linked-people.ts";
import { draft, rejected } from "./test-records-state.ts";

const hidden = new Set(["p-joining", "p-left"]);
const contact = "value:contact";
const people = (...ids: string[]) => ({ people: ids });

const shownOf = (live: Recorded | undefined, drafted?: Draft) =>
  recordsShown(
    {
      live: new Map(live === undefined ? [] : [["r", live]]),
      drafts: new Map(drafted === undefined ? [] : [["r", drafted]]),
    },
    hidden,
  );

describe("a value linking to people", () => {
  it("is shown without those hidden, and not at all when it links to nobody else", () => {
    const shown = shownOf({
      name: "Fictional",
      [contact]: people("p-left", "p-seen"),
      "value:other": people("p-joining"),
    });
    expect(shown.live.get("r")).toEqual({
      name: "Fictional",
      [contact]: people("p-seen"),
    });
  });

  it("is shown as it is to a role nobody is hidden from", () => {
    const live = new Map([["r", { [contact]: people("p-left") }]]);
    expect(recordsShown({ live, drafts: new Map() }, new Set())).toEqual({
      live,
      drafts: new Map(),
      partlySeen: new Set(),
      sharedPartlySeen: new Set(),
    });
  });
});

describe("a draft linking to people hidden", () => {
  const change = (value: unknown, others: Recorded = {}) =>
    rejected(draft("changed", { ...others, [contact]: value }));

  it.each([
    ["adds one", undefined, people("p-joining")],
    ["removes one", people("p-left"), []],
    [
      "replaces one among others",
      people("p-left", "p-seen"),
      people("p-joining", "p-seen"),
    ],
  ])("is no draft where it only %s", (_case, before, after) => {
    const shown = shownOf(
      before === undefined ? {} : { [contact]: before },
      change(after),
    );
    expect(shown.drafts.size).toBe(0);
    expect(sightOfDraft(shown, "r", () => true)).toBe("none");
  });

  it("is seen in part, without its rejection's reason, where it changes more", () => {
    const shown = shownOf({}, change(people("p-left"), { name: "New" }));
    expect(shown.drafts.get("r")).toMatchObject({
      fields: { name: "New" },
      reason: null,
    });
    expect(shown.drafts.get("r")?.fields).not.toHaveProperty([contact]);
    expect(sightOfDraft(shown, "r", () => true)).toBe("part");
  });

  it("empties the value where it replaces someone seen with someone hidden", () => {
    const shown = shownOf(
      { [contact]: people("p-seen") },
      change(people("p-joining")),
    );
    expect(shown.drafts.get("r")?.fields).toEqual({ [contact]: [] });
  });

  it("is seen whole, with its reason, where it keeps them", () => {
    const shown = shownOf(
      { [contact]: people("p-left") },
      change(people("p-left", "p-seen")),
    );
    expect(shown.drafts.get("r")).toMatchObject({
      fields: { [contact]: people("p-seen") },
      reason: "Fictional reason",
    });
    expect(sightOfDraft(shown, "r", () => true)).toBe("all");
    expect(sightOfDraft(shown, "r", () => false)).toBe("none");
  });

  it("leaves a field with no value as it is", () => {
    const fields = { name: "New", neededBy: null };
    const shown = shownOf(
      undefined,
      draft("created", { ...fields, [contact]: people("p-joining") }),
    );
    expect(shown.drafts.get("r")?.fields).toEqual(fields);
  });

  it("adds a record still, linking to none of them", () => {
    const shown = shownOf(
      undefined,
      draft("created", { name: "New", [contact]: people("p-joining") }),
    );
    expect(shown.drafts.get("r")?.fields).toEqual({ name: "New" });
    expect(sightOfDraft(shown, "r", () => true)).toBe("part");
  });

  it("removes a record still, without the reason that was rejected", () => {
    const shown = shownOf(
      { name: "Old", [contact]: people("p-left") },
      rejected(draft("deleted")),
    );
    expect(shown.drafts.get("r")).toMatchObject({
      action: "deleted",
      reason: null,
    });
  });
});

describe("what approving a draft beneath the user's own change decides", () => {
  const under = (own: Draft, shared: Recorded) =>
    shownOf(
      { name: "Old" },
      { ...own, unpublished: true, shared: draft("changed", shared) },
    );

  it.each([
    ["is seen whole where the role sees all of it", { name: "New" }, "all"],
    [
      "is seen in part where it links someone hidden",
      { name: "New", [contact]: people("p-left") },
      "part",
    ],
    [
      "is seen in part where it holds only a field the role doesn't see",
      { endDate: "2032-01-01" },
      "part",
    ],
  ])("%s, whatever the user's own does", (_case, shared, sight) => {
    for (const own of [draft("changed", { name: "Mine" }), draft("deleted")]) {
      const shown = under(own, shared);
      const seen = (field: string) => field !== "endDate";
      expect(sightToDecide(shown, "r", seen)).toBe(sight);
    }
  });

  it("is seen whole where only the user's own removal takes away a link to someone hidden", () => {
    const shown = shownOf(
      { name: "Old", [contact]: people("p-left") },
      {
        ...draft("deleted"),
        unpublished: true,
        shared: draft("changed", { name: "New" }),
      },
    );
    expect(sightOfDraft(shown, "r", () => true)).toBe("part");
    expect(sightToDecide(shown, "r", () => true)).toBe("all");
  });
});

describe("a save by a role people are hidden from", () => {
  it.each([
    ["adds to them", ["p-seen"], ["p-left"], ["p-seen", "p-left"]],
    ["keeps them when emptied", [], ["p-left", "p-seen"], ["p-left"]],
    ["keeps one asked for once", ["p-left"], ["p-left"], ["p-left"]],
  ])("in a column taking several, %s", (_case, asked, before, saved) => {
    expect(linksSaved(asked, [before], hidden, true)).toEqual(saved);
  });

  it.each([
    ["keeps them as shown, empty", [], [["p-left"]], ["p-left"]],
    ["replaces them", ["p-seen"], [["p-left"]], ["p-seen"]],
    ["empties a value it sees", [], [["p-seen"], []], []],
    [
      "puts back who was live there once it clears who it chose",
      [],
      [["p-seen"], ["p-seen"], ["p-left"]],
      ["p-left"],
    ],
    [
      "puts back who was published there first",
      [],
      [["p-seen"], ["p-joining"], ["p-left"]],
      ["p-joining"],
    ],
    [
      "leaves a value emptied by someone who saw them",
      [],
      [["p-seen"], [], ["p-left"]],
      [],
    ],
    ["empties a value nobody hidden was ever in", [], [["p-seen"]], []],
  ] as [string, string[], [string[], ...string[][]], string[]][])(
    "in a column taking one, %s",
    (_case, asked, versions, saved) => {
      expect(linksSaved(asked, versions, hidden, false)).toEqual(saved);
    },
  );
});

describe("links merged on publishing", () => {
  it.each([
    [
      "add the user's own to someone hidden added since",
      { was: people("p-seen"), mine: people("p-b", "p-seen") },
      people("p-joining", "p-seen"),
      ["p-b", "p-joining", "p-seen"],
    ],
    [
      "take off who the user took off",
      { was: people("p-b", "p-seen"), mine: people("p-seen") },
      people("p-b", "p-joining", "p-seen"),
      ["p-joining", "p-seen"],
    ],
    [
      "don't bring back someone hidden taken off since",
      { was: people("p-left"), mine: people("p-left", "p-seen") },
      null,
      ["p-seen"],
    ],
  ])("%s", (_case, own, theirs, merged) => {
    expect(linksMerged({ ...own, theirs })).toEqual(merged);
  });
});

describe("keeping one value over another", () => {
  it.each([
    [
      "someone hidden it doesn't hold",
      people("p-seen"),
      people("p-left"),
      true,
    ],
    ["someone hidden it holds too", people("p-left"), people("p-left"), false],
    ["only someone seen", null, people("p-seen"), false],
  ])("loses a hidden link: %s", (_case, kept, replaced, loses) => {
    expect(losesHidden(kept, replaced, hidden)).toBe(loses);
  });
});

it("a change to nothing but hidden links is told from one to others, or to none", () => {
  expect([
    changesOnlyHidden(null, people("p-left"), hidden),
    changesOnlyHidden(people("p-seen"), people("p-left"), hidden),
    changesOnlyHidden("a", "b", hidden),
  ]).toEqual([true, false, false]);
});
