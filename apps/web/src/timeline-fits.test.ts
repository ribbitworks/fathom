// SPDX-License-Identifier: Apache-2.0

// Tests for whether a name fits where a timeline would draw it: its width as drawn, with its frame.

import { describe, expect, it, vi } from "vitest";
import { fits, labelPadding } from "./timeline.ts";

vi.mock("./text-width.ts", async (original) => ({
  ...(await original<typeof import("./text-width.ts")>()),
  textWidth: (text: string, weight = 400) =>
    text === "Cycle 12" ? (weight === 500 ? 48 : 45) : 0,
}));

describe("whether a name fits", () => {
  it("counts a cycle block's whole frame, so a name is left out rather than cut short", () => {
    expect(labelPadding.block).toBe(15);
    expect(fits("Cycle 12", 59)).toBe(false);
    expect(fits("Cycle 12", 60)).toBe(true);
  });

  it("counts an axis tick's padding and border", () => {
    expect(fits("Cycle 12", 53, labelPadding.axis)).toBe(false);
    expect(fits("Cycle 12", 54, labelPadding.axis)).toBe(true);
  });

  it("measures a name at the weight it is drawn at", () => {
    expect(fits("Cycle 12", 60, 0, 500)).toBe(true);
    expect(fits("Cycle 12", 47, 0, 500)).toBe(false);
  });
});
