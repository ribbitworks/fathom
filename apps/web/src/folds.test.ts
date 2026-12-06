// SPDX-License-Identifier: Apache-2.0

// Tests of a long list's first few and its control's words.

import { describe, expect, it } from "vitest";
import { firstFewShown, showAllWords } from "./folds.ts";

const items = ["a", "b", "c", "d", "e"];
const none = () => false;

describe("the items a long list shows", () => {
  it("shows its first few while folded", () => {
    expect(firstFewShown(items, 3, false, none)).toEqual({
      shown: ["a", "b", "c"],
      folds: true,
    });
  });

  it("shows every item while open", () => {
    expect(firstFewShown(items, 3, true, none).shown).toEqual(items);
  });

  it("shows an item kept shown alone after the first few", () => {
    expect(
      firstFewShown(items, 3, false, (item) => item === "e").shown,
    ).toEqual(["a", "b", "c", "e"]);
  });

  it("doesn't fold a list no longer than its first few", () => {
    expect(firstFewShown(items, 5, false, none)).toEqual({
      shown: items,
      folds: false,
    });
  });
});

describe("the words of its control", () => {
  it("counts every item while folded, and reads Show less while open", () => {
    expect([showAllWords(false, 50), showAllWords(true, 50)]).toEqual([
      "Show all (50)",
      "Show less",
    ]);
  });
});
