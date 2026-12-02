// SPDX-License-Identifier: Apache-2.0

// Tests for which items of a long list to draw: where each starts, those in view, those drawn with
// some to spare and kept while scrolling a little, the room of those left out, and keeping the item
// at the top in place as sizes change.

import { describe, expect, it } from "vitest";
import {
  drawnPieces,
  offsetsOf,
  shiftAbove,
  spanInView,
  spanToDraw,
} from "./drawn-range.ts";

// Ten items of 10 pixels, then one of 50.
const offsets = offsetsOf([...Array.from({ length: 10 }, () => 10), 50]);

describe("where items start", () => {
  it("starts each after those before it, and ends after the last", () => {
    expect(offsetsOf([10, 20, 5])).toEqual([0, 10, 30, 35]);
  });

  it("has only its end with no items", () => {
    expect(offsetsOf([])).toEqual([0]);
  });
});

describe("the items in view", () => {
  it.each([
    ["the first items, from the top", { from: 0, room: 30 }, 0, 3],
    ["any item partly in view", { from: 15, room: 20 }, 1, 4],
    ["a tall item reaching into view", { from: 105, room: 10 }, 10, 11],
    ["nothing past the end", { from: 500, room: 30 }, 11, 11],
  ])("are %s", (_, view, start, end) => {
    expect(spanInView(offsets, view)).toEqual({ start, end });
  });

  it("are none in a list of no items", () => {
    expect(spanInView([0], { from: 0, room: 100 })).toEqual({
      start: 0,
      end: 0,
    });
  });
});

describe("the items drawn", () => {
  it("are those in view with the spare either side, within the list", () => {
    expect(spanToDraw(undefined, { start: 1, end: 5 }, 4, 8)).toEqual({
      start: 0,
      end: 8,
    });
    expect(spanToDraw(undefined, { start: 20, end: 30 }, 4, 100)).toEqual({
      start: 16,
      end: 34,
    });
  });

  it("stay as drawn while those in view keep half the spare either side", () => {
    const drawn = { start: 16, end: 34 };
    expect(spanToDraw(drawn, { start: 18, end: 32 }, 4, 100)).toBe(drawn);
  });

  it.each([
    ["too near the start", { start: 17, end: 30 }],
    ["too near the end", { start: 20, end: 33 }],
  ])("move once those in view come %s", (_, visible) => {
    expect(spanToDraw({ start: 16, end: 34 }, visible, 4, 100)).toEqual({
      start: visible.start - 4,
      end: visible.end + 4,
    });
  });

  it("stay at the list's ends however near those in view come", () => {
    const drawn = { start: 0, end: 12 };
    expect(spanToDraw(drawn, { start: 0, end: 12 }, 4, 12)).toBe(drawn);
  });

  it("move once the list has fewer items than were drawn", () => {
    expect(
      spanToDraw({ start: 0, end: 12 }, { start: 0, end: 6 }, 4, 8),
    ).toEqual({ start: 0, end: 8 });
  });
});

describe("what is drawn", () => {
  it("is the items with the room of those left out before, between and after them", () => {
    expect(drawnPieces(offsets, { start: 3, end: 5 }, [8])).toEqual([
      { gap: { count: 3, size: 30 } },
      { item: 3 },
      { item: 4 },
      { gap: { count: 3, size: 30 } },
      { item: 8 },
      { gap: { count: 2, size: 60 } },
    ]);
  });

  it("is each item once, in order, with only kept items within the list", () => {
    expect(drawnPieces(offsets, { start: 0, end: 2 }, [1, 0, -1, 11])).toEqual([
      { item: 0 },
      { item: 1 },
      { gap: { count: 9, size: 130 } },
    ]);
  });

  it("gives the room in whole pixels", () => {
    expect(
      drawnPieces(offsetsOf([10.4, 10.4, 10]), { start: 2, end: 3 }, []),
    ).toEqual([{ gap: { count: 2, size: 21 } }, { item: 2 }]);
  });

  it("leaves out room that takes no space", () => {
    expect(
      drawnPieces(offsetsOf([0, 0, 10]), { start: 2, end: 3 }, []),
    ).toEqual([{ item: 2 }]);
  });
});

describe("keeping the item at the top in place", () => {
  it("moves by as much as the items above it grew", () => {
    const after = offsetsOf([
      10,
      30,
      ...Array.from({ length: 8 }, () => 10),
      50,
    ]);
    expect(shiftAbove(offsets, after, 45)).toBe(65);
  });

  it("stays where it is at the top, or with no items", () => {
    const after = offsetsOf([30, 10]);
    expect(shiftAbove(offsetsOf([10, 10]), after, 0)).toBe(0);
    expect(shiftAbove([0], [0], 12)).toBe(12);
  });

  it("keeps its place within the last item when scrolled past the end", () => {
    const after = offsetsOf([20, 10]);
    expect(shiftAbove(offsetsOf([10, 10]), after, 50)).toBe(60);
  });
});
