// SPDX-License-Identifier: Apache-2.0

// When a tip of Fathom's own shows: while the pointer is on its element, or while the element has
// focus the keyboard gave it, or once a key is pressed on it, and not after Esc.

import { type KeyboardEvent, useState } from "react";
import { modifiers, pointingLast } from "./last-input.ts";

export interface TipTarget {
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export function useTipShown(): { shown: boolean; target: TipTarget } {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return {
    shown: hovered || focused,
    target: {
      onMouseEnter: () => {
        setHovered(true);
      },
      onMouseLeave: () => {
        setHovered(false);
      },
      // Focus set after a click, such as on a menu's first item or handed back as a menu closes,
      // shows none, as the browser's own focus ring doesn't.
      onFocus: () => {
        setFocused(!pointingLast());
      },
      onBlur: () => {
        setFocused(false);
      },
      // A key pressed on an element already focused, such as a menu's first item, shows its tip; Esc
      // puts it away without moving focus.
      onKeyDown: (event) => {
        if (event.key === "Escape") {
          setHovered(false);
          setFocused(false);
        } else if (!modifiers.has(event.key)) setFocused(true);
      },
    },
  };
}
