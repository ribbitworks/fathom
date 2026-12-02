// SPDX-License-Identifier: Apache-2.0

// Tests of whether a tabbed heading's tabs take a line of their own: the width boxes in a row need,
// and the choice, with room to spare before going back to one line.

import { describe, expect, it } from "vitest";
import { oneLineSpare, rowWidth, tabsOnOwnLine } from "./heading-fit.ts";

describe("the width of boxes in a row", () => {
  it("adds each box and a gap between each two", () => {
    expect(rowWidth([100, 40, 60], 8)).toBe(216);
  });

  it("has no gap for one box", () => {
    expect(rowWidth([100], 8)).toBe(100);
  });

  it("is nothing for no boxes", () => {
    expect(rowWidth([], 8)).toBe(0);
  });
});

describe("whether the tabs take a line of their own", () => {
  it("keeps one line while it fits", () => {
    expect(tabsOnOwnLine(800, 800, false)).toBe(false);
  });

  it("takes the tabs to their own line once one line doesn't fit", () => {
    expect(tabsOnOwnLine(799, 800, false)).toBe(true);
  });

  it("keeps the tabs on their own line until there is room to spare", () => {
    expect(tabsOnOwnLine(800 + oneLineSpare - 1, 800, true)).toBe(true);
  });

  it("goes back to one line with room to spare", () => {
    expect(tabsOnOwnLine(800 + oneLineSpare, 800, true)).toBe(false);
  });

  it("leaves a heading not drawn as it is", () => {
    expect(tabsOnOwnLine(0, 800, true)).toBe(true);
    expect(tabsOnOwnLine(0, 800, false)).toBe(false);
  });
});
