// SPDX-License-Identifier: Apache-2.0

// Tests for how a project's owner, live and drafted, reads to a reader who can't see some people.

import { describe, expect, it } from "vitest";
import type { Draft, Recorded } from "./draft-records.ts";
import { withOwnersShown } from "./owner-shown.ts";
import { draft, rejected } from "./test-records-state.ts";

const hidden = new Set(["p-hidden"]);

const shownOf = (live: Recorded | undefined, drafted?: Draft) => {
  const shown = withOwnersShown(
    {
      live: new Map(live === undefined ? [] : [["r", live]]),
      drafts: new Map(drafted === undefined ? [] : [["r", drafted]]),
    },
    hidden,
  );
  return { live: shown.live.get("r"), draft: shown.drafts.get("r") };
};

describe("an owner a reader can't see", () => {
  it("reads as none, live", () => {
    expect(shownOf({ ownerId: "p-hidden" }).live).toEqual({ ownerId: null });
    expect(shownOf({ ownerId: "p-seen" }).live).toEqual({ ownerId: "p-seen" });
  });

  it("makes a draft that only gives them the project no draft", () => {
    const drafted = draft("changed", { ownerId: "p-hidden" });
    expect(shownOf({ ownerId: null }, drafted).draft).toBeUndefined();
    expect(shownOf({}, drafted).draft).toBeUndefined();
  });

  it("leaves a draft's other changes, without the owner", () => {
    const drafted = draft("changed", { ownerId: "p-hidden", name: "New" });
    expect(shownOf({ ownerId: null }, drafted).draft?.fields).toEqual({
      name: "New",
    });
  });

  it("shows a change from them to someone the reader sees as from none", () => {
    const shown = shownOf(
      { ownerId: "p-hidden" },
      draft("changed", { ownerId: "p-seen" }),
    );
    expect(shown.live).toEqual({ ownerId: null });
    expect(shown.draft?.fields).toEqual({ ownerId: "p-seen" });
  });

  it.each([
    ["to them", "p-hidden", "p-seen", null],
    ["from them", "p-seen", "p-hidden", null],
    ["to them, from none", "p-hidden", null, null],
    ["between people the reader sees", "p-seen", "p-other", "Fictional reason"],
  ])(
    "sends the reason of a rejected draft changing the owner %s only where the reader sees both",
    (_, ownerId, before, reason) => {
      const drafted = rejected(draft("changed", { ownerId, name: "New" }));
      expect(shownOf({ ownerId: before }, drafted).draft?.reason).toBe(reason);
    },
  );

  it("is named by no new project drafted with them, nor is one said to be set", () => {
    const shown = shownOf(
      undefined,
      draft("created", { name: "New", ownerId: "p-hidden" }),
    );
    expect(shown.draft).toMatchObject({
      action: "created",
      fields: { name: "New" },
    });
    expect(shown.draft?.fields).not.toHaveProperty("ownerId");
  });

  it("is not named by the reason removing the project was rejected", () => {
    const shown = shownOf({ ownerId: "p-hidden" }, rejected(draft("deleted")));
    expect(shown.draft).toMatchObject({ action: "deleted", reason: null });
  });

  it("is kept from the submitted draft beneath the reader's own change too", () => {
    // Given a submitted draft giving it them and a name, beneath the reader's own choice of owner
    const own = (shared: Recorded) =>
      shownOf(
        { ownerId: null },
        {
          ...draft("changed", { ...shared, ownerId: "p-seen" }),
          unpublished: true,
          shared: draft("changed", shared),
        },
      ).draft;

    // Then the name alone comes beneath, or nothing where they are all it gives
    const named = own({ ownerId: "p-hidden", name: "New" });
    expect(named?.fields).toEqual({ ownerId: "p-seen", name: "New" });
    expect(named?.shared?.fields).toEqual({ name: "New" });
    expect(own({ ownerId: "p-hidden" })).not.toHaveProperty("shared");
    expect(own({ ownerId: "p-other" })?.shared?.fields).toEqual({
      ownerId: "p-other",
    });
  });
});
