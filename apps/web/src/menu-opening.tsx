// SPDX-License-Identifier: Apache-2.0

// Where a record's menu opens, for a table's rows, a timeline's rows and cards alike, and one
// menu that several records, such as a timeline's rows, open at a point.

import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  clickedPoint,
  MenuAtPoint,
  noPoint,
  pointBelow,
  type ScreenPoint,
} from "./app-menu.tsx";
import { actionsFor, MoreButton, opensMenu } from "./row-controls.tsx";
import { valueStore } from "./value-store.ts";

// Beside the pointer for a right-click, and under what has focus for Shift+F10 or the menu key, so
// the menu opens in the window however far the record's ⋯ is.
export const menuPoint = (event: MouseEvent | KeyboardEvent): ScreenPoint =>
  "clientX" in event ? clickedPoint(event) : pointBelow(event.currentTarget);

export interface ShownMenu {
  // The record whose menu shows, or last showed, so its items stay drawn as it closes.
  key: string;
  at: ScreenPoint;
  opened: boolean;
}

// The menu shown is kept in a store, so opening it draws the menu alone, never the rows or cards
// that open it.
export function useRecordMenu() {
  const [shown] = useState(() =>
    valueStore<ShownMenu>((kept, next) => kept === next, {
      key: "",
      at: noPoint,
      opened: false,
    }),
  );
  return useMemo(() => {
    const openAt = (key: string, at: ScreenPoint) => {
      shown.set({ key, at, opened: true });
    };
    // The event stops here, or a menu still fading takes it for a click outside and closes the new one.
    const openFrom = (key: string, event: MouseEvent | KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const at = menuPoint(event);
      openAt(key, at);
      return at;
    };
    return {
      shown,
      openAt,
      openFrom,
      // Tells whether the keys opened the menu, so the record's own keys can go on.
      onMenuKey: (key: string, event: KeyboardEvent) => {
        if (!opensMenu(event)) return false;
        openFrom(key, event);
        return true;
      },
    };
  }, [shown]);
}

export type RecordMenu = ReturnType<typeof useRecordMenu>;

// The menu last opened, given the record's items by its key. Where something else also closes it,
// such as an edit starting on a table, `stillOpen` says whether it is, and `onClose` hears it close.
export function RecordMenuAtPoint({
  menu,
  items,
  stillOpen = () => true,
  onClose,
}: {
  menu: RecordMenu;
  items: (key: string) => ReactNode;
  stillOpen?: (key: string) => boolean;
  onClose?: () => void;
}) {
  const { shown } = menu;
  const { key, at, opened } = useSyncExternalStore(shown.subscribe, shown.get);
  return (
    <MenuAtPoint
      at={at}
      opened={opened && stillOpen(key)}
      onClose={() => {
        shown.set({ key, at, opened: false });
        onClose?.();
      }}
    >
      {items(key)}
    </MenuAtPoint>
  );
}

// The ⋯ that opens a record's menu under it, marked open while that record's menu shows.
export function RecordMoreButton({
  menu,
  record,
  name,
  stopsClick = false,
}: {
  menu: RecordMenu;
  record: string;
  // The record as the ⋯ names it.
  name: string;
  // Whether a click on it stops there, as on a card that is itself a button.
  stopsClick?: boolean;
}) {
  const { shown } = menu;
  const open = useSyncExternalStore(
    shown.subscribe,
    () => shown.get().opened && shown.get().key === record,
  );
  return (
    <MoreButton
      label={actionsFor(name)}
      size="sm"
      tabIndex={-1}
      onClick={(event) => {
        if (stopsClick) event.stopPropagation();
        menu.openAt(record, pointBelow(event.currentTarget));
      }}
      aria-haspopup="menu"
      aria-expanded={open}
    />
  );
}
