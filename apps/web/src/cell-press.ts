// SPDX-License-Identifier: Apache-2.0

// What the pointer was first pressed on, for the clicks that follow. A press can move a table's rows,
// as leaving a cell being edited saves it and adds its live row, and a click can change the page, so
// both clicks of two are the first one's, wherever the browser says they landed.

import type { Place } from "./grid-places.ts";

// How far the pointer may move in a press that is still a click, in pixels.
const steady = 4;

interface Pressed {
  target: Element;
  x: number;
  y: number;
  // The table's cell pressed, if it was one.
  cell?: { element: Element; place: Place };
  // Whether the pointer then moved across words to select them.
  selects: boolean;
}

const capture = { capture: true } as const;

let pressed: Pressed | undefined;

const swallow = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

function onPress(event: MouseEvent) {
  if (event.detail > 1) return;
  pressed = {
    target: event.target as Element,
    x: event.clientX,
    y: event.clientY,
    selects: false,
  };
}

// The browser clicks what the press and the release share, or nothing, so where the rows have moved
// between them the pressed cell is clicked instead.
function onRelease(event: MouseEvent) {
  const press = pressed;
  if (event.detail > 1 || press?.cell === undefined) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > steady) {
    press.selects = document.getSelection()?.isCollapsed === false;
    // Only for the click this release ends in.
    setTimeout(() => {
      press.selects = false;
    });
    return;
  }
  if (event.target === press.target) return;
  const { element } = press.cell;
  document.addEventListener("click", swallow, capture);
  setTimeout(() => {
    document.removeEventListener("click", swallow, capture);
    (element.contains(press.target) ? press.target : element).dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
    );
  });
}

// Follows presses anywhere on the page, as the app starts, since the first of two clicks may be on
// another page than the second.
export function followPresses(): () => void {
  document.addEventListener("mousedown", onPress, capture);
  document.addEventListener("mouseup", onRelease, capture);
  return () => {
    document.removeEventListener("mousedown", onPress, capture);
    document.removeEventListener("mouseup", onRelease, capture);
    pressed = undefined;
  };
}

// Told of a press on a cell. A second one gives no cell but the first one's focus.
export function cellPressed(event: MouseEvent, element: Element, place: Place) {
  if (pressed === undefined) return;
  if (event.detail < 2) pressed.cell = { element, place };
  else if (pressed.cell?.element !== element) event.preventDefault();
}

export const pressSelects = () => pressed?.selects === true;

export const cellFirstPressed = () => pressed?.cell?.place;

// The cell a click or double click on one is for: the one first pressed, or none where that was
// elsewhere.
export const placeClicked = (
  { detail }: Pick<MouseEvent, "detail">,
  landed: Place,
): Place | undefined =>
  detail < 2 || pressed === undefined ? landed : cellFirstPressed();
