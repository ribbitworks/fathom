// SPDX-License-Identifier: Apache-2.0

// Tests for the mark of the input used last, the pointer or the keyboard.

import { afterEach, describe, expect, it } from "vitest";
import { followLastInput, pointingLast } from "./last-input.ts";

let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  document.documentElement.removeAttribute("data-pointing");
});

// A pointer move, as jsdom has no PointerEvent: a mouse event of that type, moved or still.
const moved = (by = 1) =>
  new MouseEvent("pointermove", { movementX: by, movementY: 0 });

describe("the input used last", () => {
  it("is the pointer once it moves or presses, and the keyboard once a key is pressed", () => {
    stop = followLastInput();
    expect(pointingLast()).toBe(false);
    document.dispatchEvent(moved());
    expect(pointingLast()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(pointingLast()).toBe(false);
    document.dispatchEvent(new Event("pointerdown"));
    expect(pointingLast()).toBe(true);
  });

  it("changes the page only when the input does, as the pointer moves often", async () => {
    stop = followLastInput();
    const changes: MutationRecord[] = [];
    const watching = new MutationObserver((found) => {
      changes.push(...found);
    });
    watching.observe(document.documentElement, { attributes: true });
    document.dispatchEvent(moved());
    document.dispatchEvent(moved());
    await Promise.resolve();
    watching.disconnect();
    expect(changes).toHaveLength(1);
    expect(pointingLast()).toBe(true);
  });

  it("ignores a key pressed alone to modify another, and a move with the pointer still", () => {
    stop = followLastInput();
    document.dispatchEvent(new Event("wheel"));
    expect(pointingLast()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Meta" }));
    expect(pointingLast()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    document.dispatchEvent(moved(0));
    expect(pointingLast()).toBe(false);
  });

  it("stops following once stopped", () => {
    followLastInput()();
    document.dispatchEvent(moved());
    expect(pointingLast()).toBe(false);
  });
});
