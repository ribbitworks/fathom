// SPDX-License-Identifier: Apache-2.0

// Tests for telling whether two lists hold the same items.

import { describe, expect, it } from "vitest";
import { sameItems } from "./same-items.ts";

describe("sameItems", () => {
  it("holds lists of the same items alike, whatever their order", () => {
    expect(sameItems(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameItems([], [])).toBe(true);
  });

  it("tells apart lists that differ in an item or in length", () => {
    expect(sameItems(["a"], ["b"])).toBe(false);
    expect(sameItems(["a"], ["a", "b"])).toBe(false);
  });
});
