// SPDX-License-Identifier: Apache-2.0

// Tests of what a failed count of redrawn rows says about each drawing.

import { describe, expect, it } from "vitest";
import { changesOf, explained } from "./test-redrawn-rows.ts";

const table = {};
const before = new Map<string, unknown>([
  ["sources.table", table],
  ["sources.onView", () => undefined],
]);

describe("what a drawing says of itself", () => {
  it("names the inputs changed, and that every row was drawn", () => {
    const now = new Map(before).set("sources.table", {}).set("menuFor", "a");
    expect(
      explained({
        changes: changesOf(before, now),
        ids: ["a", "b"],
        everyRow: true,
      }),
    ).toBe("- Drew every row (a, b): changed sources.table, menuFor");
  });

  it("says when no input changed, naming any new handler", () => {
    const now = new Map(before).set("sources.onView", () => undefined);
    const drawing = { ids: ["a"], everyRow: false };
    expect(explained({ ...drawing, changes: changesOf(before, before) })).toBe(
      "- Drew a: no input changed",
    );
    expect(explained({ ...drawing, changes: changesOf(before, now) })).toBe(
      "- Drew a: no input changed; new handlers sources.onView",
    );
  });

  it("says when a table is drawn for the first time", () => {
    expect(explained({ changes: undefined, ids: [], everyRow: true })).toBe(
      "- Drew every row (no record): its first drawing",
    );
  });
});
