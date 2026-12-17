// SPDX-License-Identifier: Apache-2.0

// What one click and two do in the shared table's cells: one selects and shows what is there, such as
// a record's details from its name, and two edit it.

import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
  useEffect,
  useState,
} from "react";
import {
  cellFirstPressed,
  cellPressed,
  placeClicked,
  pressSelects,
} from "./cell-press.ts";
import { showOnOpening } from "./details-focus.ts";
import { isEmpty, kindOf } from "./grid-columns.tsx";
import { isPending } from "./grid-drafts.ts";
import type { EditingGrid } from "./grid-editing.tsx";
import { type Cell, cellAround, type Place } from "./grid-places.ts";
import { modifiers } from "./last-input.ts";
import type { GridRecord } from "./record-table.ts";
import { modalOverPage } from "./saving.ts";
import { secondClickWait } from "./second-click.ts";
import { useSteady } from "./steady.ts";

// What a part of a cell opens, such as a feature named in a month, by the click on it, which the cell
// then times as it does a click on a name. Kept by the click, since a column draws the part and knows
// nothing of the grid's clicks. It is told whether focus stays in the cell, as a tap's doesn't.
type OpensPart = (keepsFocus: boolean) => void;
const opensPart = new WeakMap<Event, OpensPart>();

export const opensFromCell = (event: ReactMouseEvent, open: OpensPart) => {
  opensPart.set(event.nativeEvent, open);
};

const asking = () => document.querySelector(modalOverPage) !== null;

const listen = { capture: true } as const;
const movesOn = ["keydown", "contextmenu"] as const;

interface Clicked {
  // What the first click does, and how long after it, if anything.
  once?: (() => void) | undefined;
  after: number;
  twice: () => void;
}

// The click a second may follow. The second is told by the browser's own count of clicks in one place,
// within the system's time for a double click, and is caught before anything under it hears it, since
// what the first opened may have slid over the cell.
export function clicksInTurn() {
  let first:
    { timer: ReturnType<typeof setTimeout>; twice: () => void } | undefined;
  let touch = false;
  const moved = (event: Event) => {
    // A key such as Shift, pressed alone, does nothing yet.
    if (event instanceof KeyboardEvent && modifiers.has(event.key)) return;
    forget();
  };
  // Once the table has gone, a second click still does nothing where it lands.
  const leave = () => {
    if (first === undefined) return;
    clearTimeout(first.timer);
    first.twice = () => undefined;
  };
  const forget = () => {
    clearTimeout(first?.timer);
    first = undefined;
    document.removeEventListener("click", next, listen);
    for (const kind of movesOn) {
      document.removeEventListener(kind, moved, listen);
    }
  };
  const next = (event: MouseEvent) => {
    const twice = first?.twice;
    forget();
    if (event.detail < 2) return;
    event.preventDefault();
    event.stopPropagation();
    if (!asking()) twice?.();
  };
  return {
    leave,
    pressed: ({ pointerType }: PointerEvent) => {
      touch = pointerType === "touch";
    },
    byTouch: () => touch,
    clicked: ({ once, after, twice }: Clicked) => {
      forget();
      if (after === 0) once?.();
      first = {
        timer: setTimeout(() => {
          if (after > 0) once?.();
        }, after),
        twice,
      };
      document.addEventListener("click", next, listen);
      for (const kind of movesOn) {
        document.addEventListener(kind, moved, listen);
      }
    },
  };
}

// The clicks on the table's cells. A click on a name, or on a part that opens, such as a feature in a
// month, waits for a second one where the cell can be edited, unless it is a tap, which edits no
// name; a note and files show at once.
export function useCellClicks<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    EditingGrid<Rec, Change, Request>,
    | "table"
    | "leavingNote"
    | "selected"
    | "placeOf"
    | "cellAt"
    | "at"
    | "shownAt"
    | "startEdit"
    | "editable"
  >,
) {
  const { table, selected, placeOf, cellAt, at, shownAt } = grid;
  const { startEdit, editable, leavingNote } = grid;
  const [turns] = useState(clicksInTurn);
  useEffect(() => turns.leave, [turns]);

  // Whether a cell is the name of a record with details to show.
  const namesDetails = (cell: Cell) => {
    const { row, column } = at(cell);
    return (
      column.key === table.nameColumn &&
      table.showDetails !== undefined &&
      kindOf(column).toggled === undefined &&
      row.record !== undefined &&
      !isPending(row.record)
    );
  };

  // What one click shows, and whether it waits for a second.
  const showing = (cell: Cell, event: ReactMouseEvent) => {
    const { row, column } = at(cell);
    const { record } = row;
    if (record === undefined) return undefined;
    const part = opensPart.get(event.nativeEvent);
    if (part !== undefined) {
      return {
        once: () => {
          leavingNote(record.id, () => {
            part(!turns.byTouch());
          });
        },
        waits: true,
      };
    }
    if (namesDetails(cell)) {
      return {
        once: () => {
          if (record.id === selected) return;
          if (!turns.byTouch()) showOnOpening(record.id);
          table.showDetails?.(record);
        },
        waits: true,
      };
    }
    if (isEmpty(shownAt(row, column))) return undefined;
    const { shows } = column;
    if (shows !== undefined) {
      return {
        once: () => {
          leavingNote(record.id, () => {
            shows(record);
          });
        },
        waits: false,
      };
    }
    return kindOf(column).inPanel === true
      ? {
          once: () => {
            startEdit(cell, undefined, "one");
          },
          waits: false,
        }
      : undefined;
  };

  // The cell at a place now, if it is still shown.
  const shownAtPlace = (place: Place): Cell | undefined => {
    const cell = cellAt(place);
    return cell.row === -1 || cell.column === -1 ? undefined : cell;
  };
  // By the cell's keys, as what the first click opened may have drawn the rows again.
  const editAt = useSteady((place: Place) => {
    const cell = shownAtPlace(place);
    if (cell !== undefined) startEdit(cell, undefined, "two");
  });

  const onCellPress = (event: ReactMouseEvent, cell: Cell) => {
    const { currentTarget, nativeEvent } = event;
    // What a cell draws elsewhere, such as its menu, is pressed through it.
    if (currentTarget.contains(event.target as Node)) {
      cellPressed(nativeEvent, currentTarget, placeOf(cell));
    }
  };

  // The cell clicked, which for a second click is the first one's, wherever it landed.
  const clickedAt = (event: ReactMouseEvent, landed: Cell) => {
    const place = placeClicked(event, placeOf(landed));
    return place === undefined ? undefined : shownAtPlace(place);
  };

  const onCellClick = (event: ReactMouseEvent, landed: Cell) => {
    if (pressSelects()) return;
    const cell = clickedAt(event, landed);
    if (cell === undefined) return;
    if (kindOf(at(cell).column).toggled !== undefined) {
      startEdit(cell);
      return;
    }
    const target = event.target as Element;
    const shown = showing(cell, event);
    // A control in the cell, such as a row's tick box or a link, keeps its own click, as does a menu
    // drawn elsewhere.
    if (
      shown === undefined ||
      !event.currentTarget.contains(target) ||
      (!opensPart.has(event.nativeEvent) &&
        target.closest("a, button, input, label") !== null)
    ) {
      return;
    }
    const tapped = turns.byTouch();
    turns.clicked({
      once: shown.once,
      after: shown.waits && !tapped && editable(cell) ? secondClickWait : 0,
      twice: () => {
        // A name is changed in its details from a touch screen.
        if (!tapped || !shown.waits) editAt(placeOf(cell));
      },
    });
  };

  const onCellDoubleClick = (event: ReactMouseEvent, landed: Cell) => {
    const cell = clickedAt(event, landed);
    if (cell === undefined) return;
    if (kindOf(at(cell).column).toggled !== undefined) return;
    if (turns.byTouch() && namesDetails(cell)) return;
    startEdit(cell);
  };

  return {
    onCellPress,
    onCellClick,
    onCellDoubleClick,
    namesDetails,
    clickHandlers: {
      onPointerDown: turns.pressed,
      // A second click between the cells, as on a live row just added, is still the first one's.
      onDoubleClick: (event: ReactMouseEvent) => {
        const landed = event.target as Element;
        const place = cellFirstPressed();
        if (
          place !== undefined &&
          event.currentTarget.contains(landed) &&
          cellAround(landed) === null
        ) {
          editAt(place);
        }
      },
    },
  };
}

export type ClickingGrid<Rec extends GridRecord, Change, Request> = EditingGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof useCellClicks<Rec, Change, Request>>;
