// SPDX-License-Identifier: Apache-2.0

// Marks the page while the pointer, rather than the keyboard, was used last, so a control shown
// on hover or focus follows whichever the person is using.

const pointingAttribute = "data-pointing";

// Keys pressed alone, such as for a shortcut or zooming with the wheel, aren't moving focus.
export const modifiers: ReadonlySet<string> = new Set([
  "Alt",
  "Control",
  "Meta",
  "Shift",
]);

export const pointingLast = (page: Document = document): boolean =>
  page.documentElement.hasAttribute(pointingAttribute);

export function followLastInput(page: Document = document) {
  const root = page.documentElement;
  // The pointer moves often, so the mark changes only when the input does.
  const mark = (used: boolean) => {
    if (root.hasAttribute(pointingAttribute) !== used) {
      root.toggleAttribute(pointingAttribute, used);
    }
  };
  const onPointer = (event: Event) => {
    // A move the browser reports with the pointer still, as after a scroll, isn't the pointer used.
    if (
      event instanceof MouseEvent &&
      event.type === "pointermove" &&
      event.movementX === 0 &&
      event.movementY === 0
    ) {
      return;
    }
    mark(true);
  };
  const onKey = (event: KeyboardEvent) => {
    if (!modifiers.has(event.key)) mark(false);
  };
  const listen = { capture: true, passive: true } as const;
  const pointers = ["pointermove", "pointerdown", "wheel"] as const;
  for (const type of pointers) page.addEventListener(type, onPointer, listen);
  page.addEventListener("keydown", onKey, listen);
  return () => {
    for (const type of pointers) {
      page.removeEventListener(type, onPointer, listen);
    }
    page.removeEventListener("keydown", onKey, listen);
  };
}
