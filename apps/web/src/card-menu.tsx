// SPDX-License-Identifier: Apache-2.0

// A card's menu, as a table row's is: from a right-click beside the pointer, from Shift+F10 or the
// menu key on the card, and, on a card with room for it, from the ⋯ shown at its corner while it is
// pointed at or has focus. The ⋯ sits beside the card rather than in it, since the card is itself a
// button, and isn't a stop for Tab, as the card's keys reach the menu.

import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import classes from "./card-menu.module.css";
import { MenuTitle } from "./draft-details.tsx";
import {
  RecordMenuAtPoint,
  RecordMoreButton,
  useRecordMenu,
} from "./menu-opening.tsx";

export interface CardMenuHandlers {
  onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  // Opens the menu from the card's keys, telling whether it did, so the card's own keys can go on.
  onMenuKey: (event: KeyboardEvent<HTMLElement>) => boolean;
}

export function CardMenu({
  name,
  items,
  withMore = true,
  children,
}: {
  // The card's record, as the ⋯ names it.
  name: string;
  items: ReactNode;
  // Whether the card has room for the ⋯, which a small card, such as the Org chart's, leaves out.
  withMore?: boolean;
  children: (handlers: CardMenuHandlers) => ReactNode;
}) {
  const menu = useRecordMenu();
  return (
    <div className={classes.holder}>
      {children({
        onContextMenu: (event) => {
          menu.openFrom(name, event);
        },
        onMenuKey: (event) => menu.onMenuKey(name, event),
      })}
      {withMore && (
        <span className={classes.more}>
          <RecordMoreButton menu={menu} record={name} name={name} stopsClick />
        </span>
      )}
      <RecordMenuAtPoint
        menu={menu}
        items={() => (
          <>
            <MenuTitle>{name}</MenuTitle>
            {items}
          </>
        )}
      />
    </div>
  );
}
