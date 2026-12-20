// SPDX-License-Identifier: Apache-2.0

// What the pointer was first pressed on, for the clicks that follow. A press can move a table's rows,
// as leaving a cell being edited saves it and adds its live row, and a click can change the page, so
// both clicks of two are the first one's, wherever the browser says they landed.

import type { MouseEvent as ReactMouseEvent } from "react";
import { cellIdOf, type Place } from "./grid-places.ts";

// How far the pointer may move in a press that is still a click, in pixels.
const slack = 4;

interface Pressed {
  target: Element;
  x: number;
  y: number;
  // The table's cell pressed, if it was one, and where it then stood.
  cell?: { element: Element; place: Place; left: number; top: number };
  // Whether the pointer then moved across words to select them.
  selects: boolean;
}

const capture = { capture: true } as const;

let pressed: Pressed | undefined;

const swallow = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

// A press that opens a menu, as a right or Ctrl click does, is no click.
const forget = () => {
  pressed = undefined;
};

function onPress(event: MouseEvent) {
  if (event.button !== 0) {
    forget();
    return;
  }
  if (event.detail > 1) return;
  pressed = {
    target: event.target as Element,
    x: event.clientX,
    y: event.clientY,
    selects: false,
  };
}

// Whether a cell has moved or been drawn again since it was pressed.
function hasMoved({ element, left, top }: NonNullable<Pressed["cell"]>) {
  const now = element.getBoundingClientRect();
  return !element.isConnected || now.left !== left || now.top !== top;
}

// The browser clicks what the press and the release share, or nothing, so where the rows have moved
// between them the pressed cell is clicked instead.
function onRelease(event: MouseEvent) {
  const press = pressed;
  if (event.button !== 0 || event.detail > 1 || press === undefined) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > slack) {
    const words = document.getSelection();
    press.selects =
      words?.isCollapsed === false &&
      (press.cell?.element ?? press.target).contains(words.anchorNode);
    // Only for the click this release ends in.
    setTimeout(() => {
      press.selects = false;
    });
    return;
  }
  if (press.cell === undefined || event.target === press.target) return;
  if (!hasMoved(press.cell)) return;
  const { place } = press.cell;
  const { clientX, clientY, ctrlKey, metaKey, shiftKey, altKey } = event;
  document.addEventListener("click", swallow, capture);
  setTimeout(() => {
    document.removeEventListener("click", swallow, capture);
    const cell = document.getElementById(cellIdOf(place));
    (cell?.contains(press.target) ? press.target : cell)?.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        detail: 1,
        clientX,
        clientY,
        ctrlKey,
        metaKey,
        shiftKey,
        altKey,
      }),
    );
  });
}

// Follows presses anywhere on the page, as the app starts, since the first of two clicks may be on
// another page than the second.
export function followPresses(): () => void {
  document.addEventListener("mousedown", onPress, capture);
  document.addEventListener("mouseup", onRelease, capture);
  document.addEventListener("contextmenu", forget, capture);
  return () => {
    document.removeEventListener("mousedown", onPress, capture);
    document.removeEventListener("mouseup", onRelease, capture);
    document.removeEventListener("contextmenu", forget, capture);
    forget();
  };
}

// A press on a cell, as React gives it. What a cell draws elsewhere, such as its menu, is pressed
// through it, and is not the cell's.
export function cellPressedAt(event: ReactMouseEvent, place: Place): void {
  const { currentTarget, nativeEvent } = event;
  if (currentTarget.contains(event.target as Node)) {
    cellPressed(nativeEvent, currentTarget, place);
  }
}

// A second press lands focus on a cell that moved under the pointer, so only the first one's may take
// it.
export function cellPressed(event: MouseEvent, element: Element, place: Place) {
  if (pressed === undefined) return;
  if (event.detail < 2) {
    const { left, top } = element.getBoundingClientRect();
    pressed.cell = { element, place, left, top };
  } else if (pressed.cell?.element !== element) {
    event.preventDefault();
  }
}

// Whether the click that follows only ends a drag across words, to select them.
export const pressSelects = () => pressed?.selects === true;

export const cellFirstPressed = () => pressed?.cell?.place;

// The cell a click or double click on one is for: the one first pressed, or none where that was
// elsewhere.
export const placeClicked = (
  { detail }: Pick<MouseEvent, "detail">,
  landed: Place,
): Place | undefined =>
  detail < 2 || pressed === undefined ? landed : cellFirstPressed();
