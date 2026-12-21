// SPDX-License-Identifier: Apache-2.0

// Moves focus to a control once the page has drawn it, so focus is never left on something that has
// gone, and scrolls just enough to show it.

import { openPanelOf, panelFrame } from "./panel-frame.ts";
import { focusRoomProperty } from "./theme.ts";

// How many frames to wait for the control, which a change made through the address, such as
// opening a panel, may draw a little after the change itself.
const framesToWait = 10;

function soon(
  find: () => HTMLElement | undefined,
  act: (element: HTMLElement) => void,
  otherwise?: () => HTMLElement | null,
) {
  let framesLeft = framesToWait;
  const from = document.activeElement;
  // A press since is the person moving on, so this gives way. A press that leaves an editor starts
  // before focus is asked back from it, so its end counts too, heard as mouseup, which comes after the
  // editor is left for a tap as for a click. So does a key pressed while it waits, though not one
  // before it first looks, which is often typing meant for the control. Focus a menu hands back by
  // itself as it closes doesn't.
  let movedOn = false;
  const moveOn = () => {
    movedOn = true;
  };
  const listen = { capture: true } as const;
  document.addEventListener("pointerdown", moveOn, listen);
  document.addEventListener("mouseup", moveOn, listen);
  const done = () => {
    document.removeEventListener("keydown", moveOn, listen);
    document.removeEventListener("pointerdown", moveOn, listen);
    document.removeEventListener("mouseup", moveOn, listen);
  };
  const attempt = () => {
    const element = movedOn ? undefined : find();
    if (element !== undefined) {
      done();
      act(element);
    } else if (framesLeft > 0 && !movedOn) {
      document.addEventListener("keydown", moveOn, listen);
      framesLeft -= 1;
      requestAnimationFrame(attempt);
    } else {
      done();
      // Focus put elsewhere since stays there.
      const left = document.activeElement === from || focusLeft();
      const instead = movedOn || !left ? undefined : otherwise?.();
      if (instead != null) act(instead);
    }
  };
  setTimeout(attempt, 0);
}

// Whether nothing holds focus: the page has it, or a side panel's own frame, which takes it only so
// that Esc is heard there, as it does from a click on a button in a browser that gives buttons none.
export const focusLeft = (): boolean =>
  document.activeElement === document.body ||
  document.activeElement?.matches(panelFrame) === true;

// The first that can take focus: neither turned off nor hidden.
const firstOf = (ids: readonly string[]) => () =>
  ids
    .map((id) => document.getElementById(id))
    .find(
      (found) =>
        found !== null &&
        !found.matches(":disabled") &&
        found.closest("[hidden]") === null,
    ) ?? undefined;

const focus = (element: HTMLElement) => {
  element.focus();
};

export function focusSoon(...ids: string[]): void {
  soon(firstOf(ids), focus);
}

// Acts on an element once drawn, such as an option of a list drawn a moment after its field.
export function actOnceDrawn(
  find: () => HTMLElement | undefined,
  act: (element: HTMLElement) => void,
): void {
  soon(find, act);
}

// Puts focus on the element with the ID once drawn, or else, if it never is, on the one found
// otherwise.
export function focusIdSoon(
  id: string,
  otherwise: () => HTMLElement | null,
): void {
  soon(firstOf([id]), focus, otherwise);
}

// Scrolls an element just far enough to show all of it, as the browser leaves one it focuses half
// out of view. A table's scroll padding keeps it clear of the header and the frozen columns.
export function wholeInView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// Marks the element a focus trap focuses as it opens, after focus has been put there.
export const trapsFirst = "data-autofocus";

// Has a focus trap opening around an element, such as a panel covering a narrow screen, focus it
// first. The trap doesn't scroll to what it focuses, so the element is shown whole as it takes focus.
export function trapFocusesFirst(element: HTMLElement | null): void {
  element?.setAttribute(trapsFirst, "");
  element?.addEventListener(
    "focus",
    () => {
      wholeInView(element);
    },
    { once: true },
  );
}

// The nearest frame holding an element that scrolls, and has more than it shows, if any.
function scrollingFrameOf(element: HTMLElement): HTMLElement | undefined {
  let frame = element.parentElement;
  while (
    frame !== null &&
    !["auto", "scroll"].includes(getComputedStyle(frame).overflowY)
  ) {
    frame = frame.parentElement;
  }
  return frame === null || frame.scrollHeight <= frame.clientHeight
    ? undefined
    : frame;
}

// Scrolls the frame holding an element so the element starts at its top, leaving every frame around
// that one, such as the panel's and the page's, where it is. One taller than the frame ends at its
// foot instead, so the controls at its end, such as an editor's Save, stay in view.
function showInItsFrame(element: HTMLElement): void {
  const frame = scrollingFrameOf(element);
  if (frame === undefined) return;
  const bounds = element.getBoundingClientRect();
  frame.scrollTop +=
    bounds.top -
    frame.getBoundingClientRect().top +
    Math.max(0, bounds.height - frame.clientHeight);
}

// Scrolls the frame holding an element just far enough to show all of it, with the room for a focus
// ring around it, since the controls it holds, such as a form's buttons, draw theirs past its edge.
// Unlike wholeInView, it leaves every frame around that one, such as the panel's and the page's,
// where it is.
export function wholeInItsFrame(element: HTMLElement | null): void {
  const frame = element === null ? undefined : scrollingFrameOf(element);
  if (element === null || frame === undefined) return;
  const room =
    Number.parseFloat(
      getComputedStyle(frame).getPropertyValue(focusRoomProperty),
    ) || 0;
  const bounds = element.getBoundingClientRect();
  const top = frame.getBoundingClientRect().top;
  const bottom = top + frame.clientHeight;
  // Whole pixels, rounded out, since the browser rounds a part of one down, leaving a sliver hidden.
  // The room never takes the element's other end out of view, though one taller than the frame
  // still ends at its foot.
  const passesFoot = Math.ceil(bounds.bottom - bottom);
  const down = Math.max(
    passesFoot,
    Math.min(passesFoot + room, Math.floor(bounds.top - top)),
  );
  const passesTop = Math.ceil(top - bounds.top);
  const up = Math.max(
    passesTop,
    Math.min(passesTop + room, Math.floor(bottom - bounds.bottom)),
  );
  if (down > 0) frame.scrollTop += down;
  else if (up > 0) frame.scrollTop -= up;
}

// Focuses a control once drawn, then shows all of what goes with it, such as a form's buttons, in
// their frame, since the browser's own scroll to what it focuses may leave them out of view.
export function focusWithInViewSoon(
  ids: readonly string[],
  shownId: string,
): void {
  soon(firstOf(ids), (element) => {
    focus(element);
    wholeInItsFrame(document.getElementById(shownId));
  });
}

// Shows all of the row a label names, in the frame holding it, once drawn, leaving focus where it is.
export function labelledRowInViewSoon(labelId: string): void {
  soon(firstOf([labelId]), (label) => {
    wholeInItsFrame(label.parentElement);
  });
}

// Focuses the first control found once drawn, as focusSoon does, and shows all of it. Given what
// holds it, such as an editor with the heading over it, it shows that first in its frame instead,
// as the control alone would leave the heading hidden, and shows the control's own end,
// where a long text's cursor is.
export function focusInViewSoon(
  ids: string | readonly string[],
  shownAtTop?: string,
): void {
  soon(firstOf(typeof ids === "string" ? [ids] : ids), (element) => {
    focus(element);
    const holder =
      shownAtTop === undefined ? null : document.getElementById(shownAtTop);
    if (holder === null) {
      wholeInView(element);
      return;
    }
    showInItsFrame(holder);
    element.scrollTop = element.scrollHeight;
  });
}

// Focuses the first control found once drawn, for one known by more than its identifier. If none is
// drawn in time, it focuses the one found otherwise.
export function focusFoundSoon(
  find: () => HTMLElement | undefined,
  otherwise?: () => HTMLElement | null,
): void {
  soon(find, focus, otherwise);
}

// Once the control found now goes, such as a draft's own menu after its discard is saved, puts focus
// on it drawn anew, or else on the one found otherwise, unless focus has gone elsewhere by then. Waits
// as long as the save takes, giving way to a press or a key, as the person has moved on.
export function focusOnceGone(
  find: () => HTMLElement | undefined,
  otherwise: () => HTMLElement | null,
): void {
  const control = find();
  if (control === undefined) return;
  const listen = { capture: true } as const;
  const stop = () => {
    observer.disconnect();
    document.removeEventListener("pointerdown", stop, listen);
    document.removeEventListener("keydown", stop, listen);
  };
  const observer = new MutationObserver(() => {
    if (control.isConnected) return;
    stop();
    if (focusLeft()) {
      focusFoundSoon(find, otherwise);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("pointerdown", stop, listen);
  document.addEventListener("keydown", stop, listen);
}

// No control, for focus to go back to where nothing had focus.
export const nowhere = (): undefined => undefined;

// Where focus goes back to once a question asked from a menu closes, as it would from the menu had
// nothing been asked: the control whose menu asked it, since the menu's item is gone by then, or
// else the control focused. It is found again by its name, as its row may be drawn anew meanwhile.
export function focusOrigin(): () => HTMLElement | undefined {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body)
    return nowhere;
  const menu = active.closest('[role="menu"]');
  // A menu names its button even while it closes, when the button no longer names the menu.
  const opener =
    (menu &&
      document.getElementById(String(menu.getAttribute("aria-labelledby")))) ??
    active;
  const name = opener.getAttribute("aria-label") ?? "";
  // The row's ⋯ has the same name as its details panel's, so only the panel's is looked for there.
  const openPanel = openPanelOf(opener);
  return () =>
    opener.isConnected
      ? opener
      : ((openPanel() ?? document).querySelector<HTMLElement>(
          `[aria-label="${CSS.escape(name)}"]`,
        ) ?? undefined);
}

// Focuses a field opened to change its value, with its text selected, so typing replaces it.
export function selectSoon(id: string): void {
  soon(firstOf([id]), (element) => {
    element.focus();
    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement
    ) {
      element.select();
    }
  });
}

// Focuses the first field a refused save marked, once drawn and turned on, so the person can put
// it right rather than being left on the button that saves. A refusal marking no field leaves focus
// on that button, which the save turned off while it ran, dropping focus to the page.
export function focusRefusedSoon(form: HTMLElement): void {
  focusFoundSoon(
    () =>
      form.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)') ??
      undefined,
    () => form.querySelector<HTMLElement>('button[type="submit"]'),
  );
}

// How long a page may take to draw before focusing a control on it stops waiting for it.
const pageDrawnWithin = 3000;

const typesText = (event: KeyboardEvent) =>
  event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;

// Holds the characters typed from now on, for a control on a page being opened, so typing straight
// on, such as a new page's first row, isn't lost while the page is saved and drawn. Given the
// control's identifier, it focuses the control once drawn and gives it the characters held; stopped,
// it lets them go. Unlike focusSoon, its wait doesn't give way to keys pressed, since those keys are
// its point.
export function holdKeys() {
  const held: string[] = [];
  // Set while a held key is given, so it isn't held again.
  let giving = false;
  const hold = (event: KeyboardEvent) => {
    if (giving || !typesText(event)) return;
    event.preventDefault();
    event.stopPropagation();
    held.push(event.key);
  };
  const listen = { capture: true } as const;
  document.addEventListener("keydown", hold, listen);
  const stop = () => {
    document.removeEventListener("keydown", hold, listen);
  };
  // One a frame, as keys typed fast reach a cell, each after the cell has taken the one before; keys
  // typed meanwhile are held behind them, keeping their order, until none is left.
  const giveEach = (control: HTMLElement) => {
    const key = held.shift();
    if (key === undefined) {
      stop();
      return;
    }
    giving = true;
    control.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
    giving = false;
    requestAnimationFrame(() => {
      giveEach(control);
    });
  };
  const giveTo = (id: string) => {
    const startedAt = performance.now();
    const attempt = () => {
      const control = document.getElementById(id);
      if (control === null && performance.now() - startedAt < pageDrawnWithin) {
        requestAnimationFrame(attempt);
        return;
      }
      if (control === null) {
        stop();
        return;
      }
      control.focus();
      giveEach(control);
    };
    requestAnimationFrame(attempt);
  };
  return { giveTo, stop };
}
