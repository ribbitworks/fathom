// SPDX-License-Identifier: Apache-2.0

// The grid's one pencil over a cell that opens a form beside the table, such as New allocation from
// a month: drawn in the cell pointed at, or, while none is, the one with focus, so a grid of
// thousands of such cells holds one button, and following the pointer redraws the pencil alone.

import type { FocusEvent, PointerEvent } from "react";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CellOpenButton } from "./row-controls.tsx";
import { valueStore } from "./value-store.ts";

// The attributes naming a cell that opens a form: its row and column, such as "4 2", and what its
// pencil is called.
const opensAttribute = "data-opens";
const labelAttribute = "data-opens-label";

interface Place {
  row: number;
  column: number;
}

export const opensAttributes = ({ row, column }: Place, label: string) => ({
  [opensAttribute]: `${String(row)} ${String(column)}`,
  [labelAttribute]: label,
});

// The cells pointed at and with focus that open a form, if any.
interface Opening {
  pointed: HTMLElement | undefined;
  focused: HTMLElement | undefined;
}

// Events in the table come from its elements.
const openingCell = (target: EventTarget): HTMLElement | undefined =>
  (target as Element).closest<HTMLElement>(`[${opensAttribute}]`) ?? undefined;

const placeOf = (cell: HTMLElement): Place => {
  const [row, column] = String(cell.getAttribute(opensAttribute))
    .split(" ")
    .map(Number);
  return { row: Number(row), column: Number(column) };
};

// The cell the pencil is in, and the table's handlers that follow the pointer and focus, which set
// it without drawing the table again.
export function useCellOpening() {
  const [opening] = useState(() => {
    const store = valueStore<Opening>(
      (kept, next) =>
        kept.pointed === next.pointed && kept.focused === next.focused,
      { pointed: undefined, focused: undefined },
    );
    const change = (changed: Partial<Opening>) => {
      store.set({ ...store.get(), ...changed });
    };
    return {
      store,
      handlers: {
        onPointerOver: (event: PointerEvent) => {
          change({ pointed: openingCell(event.target) });
        },
        onPointerLeave: () => {
          change({ pointed: undefined });
        },
        // Focus moving to another cell leaves this one first, then reaches that one.
        onFocus: (event: FocusEvent) => {
          change({ focused: openingCell(event.target) });
        },
        onBlur: () => {
          change({ focused: undefined });
        },
      },
    };
  });
  return opening;
}

export function CellOpener({
  opening,
  onOpen,
}: {
  opening: ReturnType<typeof useCellOpening>;
  onOpen: (cell: Place) => void;
}) {
  const { pointed, focused } = useSyncExternalStore(
    opening.store.subscribe,
    opening.store.get,
  );
  // A cell drawn again since is another element, which the pointer or focus moving finds anew.
  const cell = [pointed, focused].find(
    (one) => one?.isConnected === true && one.hasAttribute(opensAttribute),
  );
  if (cell === undefined) return null;
  const place = placeOf(cell);
  return createPortal(
    <CellOpenButton
      label={String(cell.getAttribute(labelAttribute))}
      onOpen={() => {
        onOpen(place);
      }}
    />,
    cell,
  );
}
