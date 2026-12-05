// SPDX-License-Identifier: Apache-2.0

// A timeline row's name, as its label shows it: with its draft's marks, cut short with its whole
// name in its tip, and, where the row opens its record, a button.

import { UnstyledButton } from "@mantine/core";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import type { DraftLike } from "./draft-marks.ts";
import { timelineClasses } from "./page-styles.ts";
import { DraftedItem } from "./status-mark.tsx";
import { Tipped } from "./table-tips.tsx";

const rowRecordAttribute = "data-timeline-record";

// The name that opens a record's details on a table's timeline.
export const timelineNameSelector = (id: string) =>
  `[${rowRecordAttribute}="${CSS.escape(id)}"]`;

// The record named after one on the timeline shown, or before it at the end, if any.
export function besideOnTimeline(id: string) {
  const names = Array.from(
    document.querySelectorAll(`[${rowRecordAttribute}]`),
    (name) => name.getAttribute(rowRecordAttribute),
  );
  const at = names.indexOf(id);
  const isOther = (name: string | null) => name !== id;
  return (
    names.slice(at + 1).find(isOther) ?? names.slice(0, at).findLast(isOther)
  );
}

export function TimelineRowName({
  record,
  name,
  draft,
  onOpen,
  opensMenu = false,
  onContextMenu,
  onKeyDown,
  children = name,
}: {
  // The record's identifier, for focus to go back to its name.
  record?: string | undefined;
  name: string;
  draft: DraftLike | undefined;
  onOpen?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  // Set where opening the name opens its menu, as for a kind with no details.
  opensMenu?: boolean;
  onContextMenu?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  onKeyDown?: ((event: KeyboardEvent<HTMLElement>) => void) | undefined;
  // What the name shows, such as its colour's square before it.
  children?: ReactNode;
}) {
  return (
    <DraftedItem draft={draft}>
      <Tipped tip={name} className={timelineClasses.timelineLabelName}>
        {onOpen === undefined ? (
          children
        ) : (
          <UnstyledButton
            className={timelineClasses.timelineLabelButton}
            {...{ [rowRecordAttribute]: record }}
            onClick={onOpen}
            aria-haspopup={opensMenu ? "menu" : undefined}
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
