// SPDX-License-Identifier: Apache-2.0

// Tests for where the list a typed character opens stands, and the height it has there.

import { describe, expect, it } from "vitest";
import { listPlace, suggestionPlace } from "./suggestion-place.ts";

const windowHeight = 800;
const at = (top: number) => ({ top, bottom: top + 20 });

describe("the place of a typed character's list", () => {
  it.each([
    ["under the character, where it fits", 100, 280, "bottom-start", 668],
    [
      "under it, shortened, where two accounts fit",
      660,
      280,
      "bottom-start",
      108,
    ],
    ["under it, where it is shorter than two", 720, 40, "bottom-start", 48],
    ["above it, where less fits", 720, 280, "top-start", 708],
  ])("is %s", (_place, top, whole, placement, room) => {
    expect(listPlace(at(top), whole, windowHeight)).toEqual({
      placement,
      room,
    });
  });

  it("is under it in a window with little room either side", () => {
    expect(listPlace(at(40), 280, 120).placement).toBe("bottom-start");
  });

  it("is measured again once its side or its height changes, then left", () => {
    const floating = document.createElement("div");
    const inItsRoom = suggestionPlace.floatingUi?.middleware?.[0];
    const placed = (placement: string) =>
      inItsRoom?.fn({
        placement,
        elements: {
          floating,
          reference: {
            getBoundingClientRect: () => at(window.innerHeight - 40),
          },
        },
      } as unknown as Parameters<typeof inItsRoom.fn>[0]);
    expect(placed("bottom-start")).toEqual({
      reset: { placement: "bottom-start", rects: true },
    });
    floating.append(document.createElement("div"));
    Object.defineProperty(floating.firstElementChild, "scrollHeight", {
      value: 280,
    });
    expect(placed("bottom-start")).toEqual({
      reset: { placement: "top-start", rects: true },
    });
    expect(placed("top-start")).toEqual({});
  });
});
