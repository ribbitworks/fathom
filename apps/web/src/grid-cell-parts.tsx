// SPDX-License-Identifier: Apache-2.0

// The parts of the shared table's cells its rows are drawn with: a cell reached by Tab, a new row's
// mark and problem, and a first value cut short under a refusal.

import { Table } from "@mantine/core";
import {
  type ComponentProps,
  type ReactNode,
  useSyncExternalStore,
} from "react";
import type { Place, PlaceStore } from "./grid-places.ts";
import { tableCellClass } from "./mantine-classes.ts";
import { tintsBeside } from "./draft-marks.ts";
import type { Renaming } from "./grid-drafts.ts";
import { recordTableClasses } from "./page-styles.ts";
import type { GridDraft } from "./record-table.ts";

// An empty value's stand-in, unless a warning in its place says the same, so the words show once.
export const unlessWarned = (
  standIn: string | undefined,
  warning: { words: string } | undefined,
) => (standIn === warning?.words ? undefined : standIn);

// The cell after a row's last in a table with no ⋯ column, which draws the row to the table's edge.
export const EmptyCell = () => (
  <Table.Td aria-hidden="true" className={recordTableClasses.emptyColumn} />
);

// A record's cell, reached by Tab while it is the one selected. It's a plain cell in the table's own
// style, since a table draws a thousand, and Mantine's component for each takes longer to draw.
export function SelectableCell({
  activeAt,
  isSelectedAt,
  columnBorders,
  className,
  ...cell
}: ComponentProps<"td"> & {
  columnBorders: boolean;
  activeAt: PlaceStore;
  isSelectedAt: (place: Place | undefined) => boolean;
}) {
  const selected = useSyncExternalStore(activeAt.subscribe, () =>
    isSelectedAt(activeAt.get()),
  );
  return (
    <td
      {...cell}
      data-with-column-border={columnBorders || undefined}
      className={[tableCellClass, className].join(" ")}
      tabIndex={selected ? 0 : -1}
    />
  );
}

// How a name a click opens the details from says so, and whether they are open.
export const detailsCell = (names: boolean, open: boolean) =>
  names
    ? {
        "data-names-details": "",
        "aria-expanded": open,
        "aria-keyshortcuts": "Meta+Enter Control+Enter",
      }
    : {};

// What the mark of a new row being filled in says, until its record is added: that it is new, and
// what is wrong with it so far, or otherwise the required columns still empty.
export function newRowWords(
  missing: readonly string[],
  wrong: string | undefined,
) {
  const status = "New, not saved yet";
  const detail =
    wrong ?? (missing.length > 0 ? `${missing.join(", ")} needed` : undefined);
  return detail === undefined ? status : `${status}: ${detail}`;
}

// What is wrong with a new row so far, in red after its value, announced as it is found, since it
// is a problem to fix rather than a mark's words.
export function NewRowWrong({
  wrong,
  id,
}: {
  wrong: string | undefined;
  id: string;
}) {
  return (
    <span aria-live="polite">
      {wrong !== undefined && (
        <span id={id} className={recordTableClasses.newMarkWrong}>
          {wrong}
        </span>
      )}
    </span>
  );
}

// A row's first value, cut short in its cell as every value is while a refusal under it runs on past
// the cell. It is always wrapped, so its editor isn't drawn afresh when a refusal comes or goes.
export function FirstValue({
  first,
  clipped,
  children,
}: {
  first: boolean;
  clipped: boolean;
  children: ReactNode;
}) {
  return first ? (
    <span
      className={clipped ? recordTableClasses.recordClippedValue : undefined}
    >
      {children}
    </span>
  ) : (
    children
  );
}

// A value its marking draft changes, beside live: tinted in that draft's state, or, for a private
// change, only semibold. In a private row, another draft's value is only semibold whatever its
// state, as a renamed choice is; the row's own is faint red where a rejection gave it back. Where a
// cell's content sets its own parts in semibold, the cell has the tint alone.
export function markedCellClass(
  column: { semiboldParts?: boolean | undefined },
  cellDraft: GridDraft,
  rowDraft?: GridDraft,
) {
  const marked =
    rowDraft !== undefined && !tintsBeside(rowDraft) && cellDraft !== rowDraft
      ? recordTableClasses.changedValue
      : cellDraft.state === "rejected"
        ? recordTableClasses.rejectedCell
        : tintsBeside(cellDraft)
          ? recordTableClasses.draftCell
          : recordTableClasses.changedValue;
  return column.semiboldParts === true
    ? [marked, recordTableClasses.semiboldParts].join(" ")
    : marked;
}

// A value another draft changes, by renaming a choice it holds or as another record's draft: in a
// tinted row, tinted as that draft's state; else only semibold.
export const renamedCellClass = (
  renamed: Renaming | undefined,
  rowDraft: GridDraft | undefined,
) =>
  renamed === undefined
    ? ""
    : rowDraft === undefined ||
        !tintsBeside(rowDraft) ||
        !tintsBeside(renamed.draft)
      ? recordTableClasses.changedValue
      : renamed.draft.state === "rejected"
        ? recordTableClasses.rejectedCell
        : recordTableClasses.draftCell;
