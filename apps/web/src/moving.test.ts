// SPDX-License-Identifier: Apache-2.0

// Tests for the step Alt with an arrow key asks for, the places a drag moved an item between, and
// a dragged item's look.

import { describe, expect, it } from "vitest";
import { droppedPlaces, liftedWhileDragging, stepOf } from "./moving.ts";

const key = (
  name: string,
  held: Partial<Record<"alt" | "meta" | "ctrl", true>>,
) => ({
  key: name,
  altKey: held.alt === true,
  metaKey: held.meta === true,
  ctrlKey: held.ctrl === true,
});

describe("the step a key asks for", () => {
  it.each([
    ["Alt with the up arrow", key("ArrowUp", { alt: true }), -1],
    ["Alt with the down arrow", key("ArrowDown", { alt: true }), 1],
    ["the down arrow alone", key("ArrowDown", {}), undefined],
    ["Alt with another key", key("ArrowLeft", { alt: true }), undefined],
    [
      "Alt and Cmd with an arrow",
      key("ArrowUp", { alt: true, meta: true }),
      undefined,
    ],
    [
      "Alt and Ctrl with an arrow",
      key("ArrowDown", { alt: true, ctrl: true }),
      undefined,
    ],
  ])("is right for %s", (_, event, step) => {
    expect(stepOf(event)).toBe(step);
  });
});

describe("the places a drag moved an item between", () => {
  it("are where it was and where it was dropped", () => {
    expect(
      droppedPlaces({
        source: { index: 0, droppableId: "mine" },
        destination: { index: 2, droppableId: "mine" },
      }),
    ).toEqual({ from: 0, to: 2 });
  });

  it.each([
    ["dropped where it was", { index: 1, droppableId: "mine" }],
    ["dropped outside the list", null],
  ])("are none when %s", (_, destination) => {
    expect(
      droppedPlaces({ source: { index: 1, droppableId: "mine" }, destination }),
    ).toBeUndefined();
  });
});

describe("a dragged item", () => {
  it("is lifted only while it is being dragged", () => {
    expect([
      liftedWhileDragging("row", false, "lifted"),
      liftedWhileDragging("row", true, "lifted"),
    ]).toEqual(["row", "row lifted"]);
  });
});
