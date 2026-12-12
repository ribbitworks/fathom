// SPDX-License-Identifier: Apache-2.0

// Tests for which of the user's unpublished changes are asked for, and which publishing them takes
// along.

import { describe, expect, it } from "vitest";
import { noDrafts } from "./drafts.ts";
import { askedAmong, heldAmong, publishedAlong } from "./unpublished-links.ts";

// A list, a choice added to it, a person given the choice, and a feature saved with nothing else.
const changes = [
  {
    subject: "the person Avery Fictional",
    action: "changed" as const,
    key: "person p1",
    linked: ["list-item c1"],
  },
  {
    subject: "the choice North in Sites",
    action: "created" as const,
    key: "list-item c1",
    linked: ["list l1"],
  },
  {
    subject: "the list Sites",
    action: "created" as const,
    key: "list l1",
    linked: [],
  },
  {
    subject: "the feature Offline Sync",
    action: "changed" as const,
    key: "feature f1",
    linked: [],
  },
];

describe("the changes published along with one", () => {
  it("takes every change it uses, the whole way along, in the order listed", () => {
    expect(
      publishedAlong(changes, { ...noDrafts(), people: ["p1"] }).map(
        ({ key }) => key,
      ),
    ).toEqual(["list-item c1", "list l1"]);
  });

  it("takes nothing along with a change linked to no other", () => {
    expect(
      publishedAlong(changes, {
        ...noDrafts(),
        records: [{ type: "feature", id: "f1" }],
      }),
    ).toEqual([]);
  });

  it("takes nothing along with a change the list doesn't hold yet", () => {
    expect(publishedAlong(changes, { ...noDrafts(), people: ["p9"] })).toEqual(
      [],
    );
  });
});

describe("the changes asked for", () => {
  it("are those the list holds, in its order", () => {
    expect(
      askedAmong(changes, {
        ...noDrafts(),
        people: ["p1", "p9"],
        records: [{ type: "feature", id: "f1" }],
      }).map(({ key }) => key),
    ).toEqual(["person p1", "feature f1"]);
  });
});

describe("the changes Submit leaves private", () => {
  const held = (names: string[]) => ({
    names,
    submittedAt: "2026-12-11T10:00:00Z",
  });

  it("are those another's waiting draft holds and those that use them, with whose drafts", () => {
    const listed = changes.map((change) =>
      change.key === "list-item c1"
        ? { ...change, heldBy: held(["Ana Brandt"]) }
        : change,
    );

    const left = heldAmong(listed, ["person p1", "list-item c1", "list l1"]);

    expect([...left.keys]).toEqual(["person p1", "list-item c1"]);
    expect(left.holders).toEqual({ names: ["Ana Brandt"], unnamed: false });
  });

  it("are none of those not going", () => {
    const listed = changes.map((change) =>
      change.key === "feature f1"
        ? { ...change, heldBy: held(["Ana Brandt"]) }
        : change,
    );

    expect(heldAmong(listed, ["person p1"])).toEqual({
      keys: new Set(),
      holders: { names: [], unnamed: false },
    });
  });

  it("name each holder once, and say where a draft names nobody", () => {
    const listed = changes.map((change) =>
      change.key === "person p1"
        ? { ...change, heldBy: held(["Ana Brandt", "Kai Lindqvist"]) }
        : change.key === "feature f1"
          ? { ...change, heldBy: held([]) }
          : change.key === "list l1"
            ? { ...change, heldBy: held(["Kai Lindqvist"]) }
            : change,
    );

    expect(
      heldAmong(
        listed,
        listed.map(({ key }) => key),
      ).holders,
    ).toEqual({ names: ["Ana Brandt", "Kai Lindqvist"], unnamed: true });
  });
});
