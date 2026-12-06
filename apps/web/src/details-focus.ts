// SPDX-License-Identifier: Apache-2.0

// Where focus goes as a record's details open: on the record's name, or on one of its values when
// opened at it, as a Files cell opens them at its files.

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { focusInViewSoon, focusSoon, wholeInView } from "./focus.ts";
import { valueStore } from "./value-store.ts";

interface Asked {
  recordId: string;
  // The element focus goes to, once drawn.
  id: string;
}

const asked = valueStore<Asked | undefined>((kept, next) => kept === next);

const pressed = ["pointerdown", "keydown"] as const;

// Asks for focus on an element of a record's details as they next open, or now, while they are
// open. A press before they open is the person moving on, as when leaving a form is refused, so the
// request goes, and never moves focus on a later opening.
export function focusOnOpening(recordId: string, id: string): void {
  const request = { recordId, id };
  asked.set(request);
  const movedOn = () => {
    for (const kind of pressed) {
      document.removeEventListener(kind, movedOn, { capture: true });
    }
    if (asked.get() === request) asked.set(undefined);
  };
  for (const kind of pressed) {
    document.addEventListener(kind, movedOn, { capture: true });
  }
}

// The element asked for in a record's details, if any, which is then no longer asked for.
function takeAsked(recordId: string): string | undefined {
  const wanted = asked.get();
  if (wanted?.recordId !== recordId) return undefined;
  asked.set(undefined);
  return wanted.id;
}

// Marks the element asked for as a narrow screen's focus trap's first, which it focuses as it
// opens, after focus has been put there.
const trapsFirst = "data-autofocus";
const markedAsked = "data-asked-focus";

// Puts focus on the element asked for as a record's details open, or are asked again while open,
// else on its title as each record opens.
export function useDetailsFocus(recordId: string, titleId: string) {
  const wanted = useSyncExternalStore(asked.subscribe, asked.get);
  const opened = useRef<string>(undefined);
  useLayoutEffect(() => {
    const at = takeAsked(recordId);
    const shown = `${recordId} ${titleId}`;
    if (at !== undefined) {
      for (const marked of document.querySelectorAll(`[${markedAsked}]`)) {
        marked.removeAttribute(trapsFirst);
        marked.removeAttribute(markedAsked);
      }
      const element = document.getElementById(at);
      element?.setAttribute(trapsFirst, "");
      element?.setAttribute(markedAsked, "");
      // A narrow screen's focus trap focuses it without scrolling, which can leave it out of view.
      element?.addEventListener(
        "focus",
        () => {
          wholeInView(element);
        },
        { once: true },
      );
      focusInViewSoon(at, titleId);
    } else if (opened.current !== shown) focusSoon(titleId);
    opened.current = shown;
  }, [recordId, titleId, wanted]);
}
