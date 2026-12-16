// SPDX-License-Identifier: Apache-2.0

// Unit tests for whose waiting draft holds a private change: those whose values it changes, or
// everyone with a value in the draft where either means the whole record.

import { describe, expect, it } from "vitest";
import { type DraftRow, holdersOf, withMakersTold } from "./draft-holds.ts";
import {
  lisbon,
  maker,
  porto,
  privateChange,
  published,
  removal,
} from "./test-private-changes.ts";

const ben = "user-ben";

const change = (...args: Parameters<typeof privateChange>): DraftRow => ({
  ...privateChange(...args),
  recordType: "person",
});

// Ana's waiting draft, where she changed the Site and Cy the name.
const waiting = published({ site: porto, preferredName: "Kai Lind" });
const made = maker(
  [
    ["site", "user-ana"],
    ["preferredName", "user-cy"],
  ],
  ["user-ana", "user-cy"],
);

describe("whose waiting draft holds a private change", () => {
  it("is whoever changed the value it changes", () => {
    const mine = change({ site: lisbon }, { site: porto });
    expect(holdersOf(mine, waiting, made, ben)).toEqual(["user-ana"]);
  });

  it("is everyone whose values it changes", () => {
    const mine = change(
      { site: lisbon, preferredName: "Kai Lindqvist" },
      { site: porto, preferredName: "Kai Lind" },
    );
    expect(holdersOf(mine, waiting, made, ben).sort()).toEqual([
      "user-ana",
      "user-cy",
    ]);
  });

  it("is nobody for a value the draft leaves alone", () => {
    const mine = change({ level: "L4" }, { level: "L3" });
    expect(holdersOf(mine, waiting, made, ben)).toEqual([]);
  });

  it("is never the user, whose own values they change again", () => {
    const own = maker(
      [
        ["site", ben],
        ["preferredName", "user-cy"],
      ],
      ["user-cy", ben],
    );
    const mine = change({ site: lisbon }, { site: porto });
    expect(holdersOf(mine, waiting, own, ben)).toEqual([]);
  });

  it("is the maker of a value that changes together with the one it changes", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    const together = maker(
      [
        ["managerId", "user-ana"],
        ["managerFrom", "user-cy"],
      ],
      ["user-ana", "user-cy"],
    );
    const mine = change({ managerId: "m3" }, { managerId: "m2" });
    expect(holdersOf(mine, draft, together, ben)).toEqual(["user-cy"]);
  });

  it("is everyone with a value in it for a removal", () => {
    const mine = change({}, { site: porto }, "deleted");
    expect(holdersOf(mine, waiting, made, ben).sort()).toEqual([
      "user-ana",
      "user-cy",
    ]);
  });

  it("is whoever added the record while its addition waits, for any value", () => {
    const added = { ...waiting, action: "created" as const };
    const mine = change({ level: "L4" }, { level: "L3" });
    expect(holdersOf(mine, added, made, ben)).toEqual(["user-ana"]);
  });

  it("is whoever removed the record while its removal waits", () => {
    const mine = change({ level: "L4" }, { level: "L3" });
    expect(holdersOf(mine, removal, maker([], ["user-ana"]), ben)).toEqual([
      "user-ana",
    ]);
  });

  it("is nobody for a take-back of the draft", () => {
    const mine = change({}, {});
    expect(holdersOf(mine, waiting, made, ben)).toEqual([]);
  });
});

describe("a draft as the user is told who made it", () => {
  const told = maker([["preferredName", "user-cy"]], ["user-cy"]);

  it("leaves out a value whose maker they aren't told of", () => {
    expect(withMakersTold(waiting, made, told).fields).toEqual({
      preferredName: "Kai Lind",
    });
    expect(withMakersTold(waiting, made, undefined).fields).toEqual({});
  });

  it("keeps a value no maker is known for", () => {
    expect(withMakersTold(waiting, told, told)).toEqual(waiting);
    expect(withMakersTold(waiting, undefined, told)).toEqual(waiting);
  });
});
