// SPDX-License-Identifier: Apache-2.0

// What moving an item looks like wherever people set an order: its menu's moves, with their keys,
// and the grip a screen with a pointer drags it by.

import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { Menu } from "@mantine/core";
import { Icon } from "./icons.tsx";
import { shortcutsFor } from "./menu-shortcuts.ts";
import classes from "./move-items.module.css";

// The class of an item holding a grip, which shows the grip while the item is pointed at or has
// focus.
export const gripHolder = classes.holder;

const shortcuts = shortcutsFor(navigator.userAgent);

// Move to top, Move up, Move down and Move to bottom, each turned off where the item can't go. Each
// asks for the place the item goes to, counting from the first. The keys show only where they move
// the item from where the menu is, such as a row's own menu, not a page's ⋯ away from its link.
export function MoveItems({
  index,
  count,
  keys = true,
  onMove,
}: {
  index: number;
  count: number;
  keys?: boolean;
  onMove: (to: number) => void;
}) {
  const first = index === 0;
  const last = index === count - 1;
  return (
    <>
      <Menu.Item
        disabled={first}
        onClick={() => {
          onMove(0);
        }}
      >
        Move to top
      </Menu.Item>
      <Menu.Item
        disabled={first}
        rightSection={keys ? <kbd>{shortcuts.up}</kbd> : undefined}
        onClick={() => {
          onMove(index - 1);
        }}
      >
        Move up
      </Menu.Item>
      <Menu.Item
        disabled={last}
        rightSection={keys ? <kbd>{shortcuts.down}</kbd> : undefined}
        onClick={() => {
          onMove(index + 1);
        }}
      >
        Move down
      </Menu.Item>
      <Menu.Item
        disabled={last}
        onClick={() => {
          onMove(count - 1);
        }}
      >
        Move to bottom
      </Menu.Item>
    </>
  );
}

// The grip an item is dragged by: out of the way of Tab and screen readers, which move it with Alt
// and the arrow keys or its menu instead.
export function Grip({
  handle,
  className,
}: {
  handle?: DraggableProvidedDragHandleProps | null | undefined;
  className: string | undefined;
}) {
  return (
    <span
      {...handle}
      className={[classes.grip, className].join(" ")}
      tabIndex={-1}
      aria-hidden
    >
      <Icon name="grip" size={14} />
    </span>
  );
}
