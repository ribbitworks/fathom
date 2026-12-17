// SPDX-License-Identifier: Apache-2.0

// The ⋯ every menu shares, the keys that open one, and the button over a planned hire's Name cell.

import { ActionIcon, Button } from "@mantine/core";
import type { KeyboardEvent, MouseEvent } from "react";
import { Icon } from "./icons.tsx";
import classes from "./row-controls.module.css";

// The keys that open a row's or card's menu from the keyboard.
export const opensMenu = (event: KeyboardEvent): boolean =>
  event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);

// What a menu of one thing's actions is called.
export const actionsFor = (name: string) => `Actions for ${name}`;

// The ⋯ that opens a menu, such as a record's, its drafts' or the unpublished changes'.
export function MoreButton({
  label,
  ...button
}: {
  label: string;
  size?: "sm";
  id?: string;
  tabIndex?: number;
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  "aria-haspopup"?: "menu";
  "aria-expanded"?: boolean;
}) {
  return (
    <ActionIcon
      variant="subtle"
      color="gray"
      aria-label={label}
      // What the menu gives its target, such as opening it on a click.
      {...button}
    >
      <Icon name="more" />
    </ActionIcon>
  );
}

export function FillHireButton({
  name,
  onFill,
}: {
  name: string;
  onFill: () => void;
}) {
  return (
    <Button
      variant="default"
      size="compact-xs"
      tabIndex={-1}
      className={classes.fillHire}
      aria-label={`Fill ${name}`}
      // The cell would otherwise take the click as choosing it. Only the click is kept from it: the
      // press reaches the page, so an open menu closes, as on any click outside it.
      onClick={(event) => {
        event.stopPropagation();
        onFill();
      }}
    >
      Fill
    </Button>
  );
}
