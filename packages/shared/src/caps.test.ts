// SPDX-License-Identifier: Apache-2.0

// Tests for what the caps share: wording a count, the room left and passing a cap.

import { describe, expect, it } from "vitest";
import { capped, passesCap, roomLeft } from "./caps.ts";

describe("capped", () => {
  it("groups a count's thousands", () => {
    expect(capped(5000)).toBe("5,000");
    expect(capped(50)).toBe("50");
  });
});

describe("roomLeft", () => {
  it.each([
    [100, 98, 2],
    [100, 100, 0],
    [100, 101, 0],
  ])("leaves room under %i with %i held for %i", (most, held, room) => {
    expect(roomLeft(most, held)).toBe(room);
  });
});

describe("passesCap", () => {
  it.each([
    [99, 1, false],
    [100, 1, true],
    [100, 0, false],
    [101, 0, true],
  ])("with %i held and %i added, passes 100: %s", (held, adding, passes) => {
    expect(passesCap(100, held, adding)).toBe(passes);
  });

  it("asks of those held alone when nothing is added", () => {
    expect(passesCap(100, 101)).toBe(true);
  });
});
