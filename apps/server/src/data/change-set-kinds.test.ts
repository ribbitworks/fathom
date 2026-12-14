// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rules of each kind of change set.

import { describe, expect, it } from "vitest";
import {
  kindsWhere,
  makerKinds,
  rulesOf,
  storedKind,
} from "./change-set-kinds.ts";

describe("a kind of change set as stored", () => {
  it("is the kind it names, when the server knows it", () => {
    expect(storedKind("gone")).toBe("gone");
  });

  it("is saved changes, when the server no longer knows it", () => {
    expect(storedKind("retired-kind")).toBe("edit");
    expect(rulesOf("retired-kind").shownAs).toBe("edit");
  });
});

describe("undoing a withdrawal because its record is gone", () => {
  it("is refused, since there is no record to put the changes back on", () => {
    expect(rulesOf("gone").undoRefused).toBe(
      "Changes withdrawn because their record is gone can't be undone.",
    );
  });
});

describe("the kinds of change set for who changed a draft", () => {
  it("start again with a decision", () => {
    expect([...makerKinds.resets].sort()).toEqual(
      kindsWhere(({ resetsMakers }) => resetsMakers).sort(),
    );
    expect(makerKinds.resets.has("approval")).toBe(true);
    expect(makerKinds.resets.has("edit")).toBe(false);
  });

  it("neither change a draft nor start again for a change that touches no draft", () => {
    expect(makerKinds.changesNothing.has("edit")).toBe(false);
    expect(makerKinds.changesNothing.has("gone")).toBe(false);
    expect(makerKinds.resets.has("gone")).toBe(false);
  });
});

describe("the kinds of change set that end their maker's earlier private ones", () => {
  it("are a user's private changes all discarded at once", () => {
    expect(kindsWhere(({ endsOpen }) => endsOpen)).toEqual(["withdrawal"]);
  });
});
