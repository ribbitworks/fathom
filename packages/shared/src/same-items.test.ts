// SPDX-License-Identifier: Apache-2.0

// Tests for telling whether two lists hold the same items, in any order or in the same one.

import { describe, expect, it } from "vitest";
import { sameItems, sameOrder } from "./same-items.ts";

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

describe("sameOrder", () => {
  it("holds lists of the very same items in the same order alike", () => {
    const item = { id: "a" };
    expect(sameOrder([item, "b"], [item, "b"])).toBe(true);
    expect(sameOrder([], [])).toBe(true);
  });

  it("tells apart lists that differ in order, in an item or in length", () => {
    expect(sameOrder(["a", "b"], ["b", "a"])).toBe(false);
    expect(sameOrder([{ id: "a" }], [{ id: "a" }])).toBe(false);
    expect(sameOrder(["a"], ["a", "b"])).toBe(false);
  });
});
