// SPDX-License-Identifier: Apache-2.0

// A timeline row's name, as its label shows it: with its draft's marks, cut short with its whole
// name in its tip, and, where the row opens its record, a button.

import { UnstyledButton } from "@mantine/core";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import type { DraftLike } from "./draft-marks.ts";
import classes from "./pages.module.css";
import { DraftedItem } from "./status-mark.tsx";
import { Tipped } from "./table-tips.tsx";

export function TimelineRowName({
  name,
  draft,
  heldBy,
  onOpen,
  onContextMenu,
  onKeyDown,
  children = name,
}: {
  name: string;
  draft: DraftLike | undefined;
  heldBy: string | undefined;
  onOpen?: (() => void) | undefined;
  onContextMenu?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  onKeyDown?: ((event: KeyboardEvent<HTMLElement>) => void) | undefined;
  // What the name shows, such as its colour's square before it.
  children?: ReactNode;
}) {
  return (
    <DraftedItem draft={draft} heldBy={heldBy}>
      <Tipped tip={name} className={classes.timelineLabelName}>
        {onOpen === undefined ? (
          children
        ) : (
          <UnstyledButton
            className={classes.timelineLabelButton}
            onClick={onOpen}
            onContextMenu={onContextMenu}
            onKeyDown={onKeyDown}
          >
            {children}
          </UnstyledButton>
        )}
      </Tipped>
    </DraftedItem>
  );
}
