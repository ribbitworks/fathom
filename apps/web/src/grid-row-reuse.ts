// SPDX-License-Identifier: Apache-2.0

// Reusing the shared table's drawn rows while only what some rows show changes, an edit or an open
// menu, so opening, typing into or closing a cell's editor, or opening or closing a row's menu,
// draws again only the rows it touches, not every row of a long table.

import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { useGridState } from "./grid-selection.ts";

type GridState = ReturnType<typeof useGridState>;

// What an edit starting, going on or ending changes in the table's state, which every row but the
// ones edited ignores.
const editKeys: ReadonlySet<string> = new Set<keyof GridState>([
  "editingAt",
  "openedWith",
]);

// The row whose menu is open, which every other row ignores.
const menuKey: keyof GridState = "menuFor";

const openMenuKey = (state: object): string | undefined =>
  (state as Partial<Pick<GridState, "menuFor">>).menuFor?.key;

interface DrawnRow {
  rowIndex: number;
  // The row index assistive technology hears for the row's first line.
  ariaStart: number | undefined;
  drawn: ReactNode[];
}

interface Drawn {
  // What the table was given and keeps, and its state, less the edit's and the open menu: none a
  // function.
  others: Map<string, unknown>;
  edit: Map<string, unknown>;
  menuRow: string | undefined;
  editingRow: number | undefined;
  // The rows drawn, by index, as a table drawing only those in view moves them.
  shownRows: string;
  rows: Map<string, DrawnRow>;
}

function inputsOf(
  sources: object,
  state: object,
): Pick<Drawn, "others" | "edit"> {
  const entries: [string, unknown][] = [
    ...Object.entries(sources).map(([key, value]): [string, unknown] => [
      `sources.${key}`,
      value,
    ]),
    ...Object.entries(state).filter(([key]) => key !== menuKey),
  ].filter(([, value]) => typeof value !== "function");
  return {
    others: new Map(entries.filter(([key]) => !editKeys.has(key))),
    edit: new Map(entries.filter(([key]) => editKeys.has(key))),
  };
}

const sameInputs = (
  before: Map<string, unknown>,
  now: Map<string, unknown>,
): boolean =>
  before.size === now.size &&
  [...now].every(([key, value]) => Object.is(before.get(key), value));

// Rows are reused only when the edit, the row whose menu is open or the rows in view have changed and
// nothing else has, so a page drawing the table again, with whatever its cells read, draws every row. The rows those
// touch, before and now, are always drawn again, as are new rows. A reused row keeps the event
// handlers it was drawn with, which is safe as it is never one of those: each handler asks about
// the edit only for its own cell, or for a new row. Each drawing is compared with the last one put
// on screen, not the last one made, as React may make one twice, as in development.
export function useRowReuse(state: object) {
  const drawn = useRef<Drawn>(undefined);
  const made = useRef<Drawn>(undefined);
  useLayoutEffect(() => {
    drawn.current = made.current;
  });
  return {
    rowReuse: {
      draw: <Row>(
        sources: object,
        rows: readonly Row[],
        keyOf: (row: Row) => string,
        reusable: (row: Row) => boolean,
        editingRow: number | undefined,
        drawRow: (row: Row, rowIndex: number) => ReactNode[],
        // Each row's first row index, as assistive technology hears it, and the rows drawn, by
        // index, where the table draws only those in view; all of them otherwise.
        drawing: {
          ariaStarts?: readonly number[];
          items?: readonly number[];
        } = {},
      ): ReactNode[][] => {
        const { others, edit } = inputsOf(sources, state);
        const menuRow = openMenuKey(state);
        const { ariaStarts, items = rows.map((_, index) => index) } = drawing;
        const shownRows = items.join(" ");
        const last = drawn.current;
        const reusing =
          last !== undefined &&
          sameInputs(last.others, others) &&
          (!sameInputs(last.edit, edit) ||
            last.menuRow !== menuRow ||
            last.shownRows !== shownRows);
        // The rows a menu opened or closed on, drawn again as it shows or goes.
        const menuRows = new Set([last?.menuRow, menuRow]);
        // Rows not drawn this time are kept, as they were drawn, for scrolling back to them, but
        // for those a menu or an edit leaves out of date.
        const rowsNow = new Map<string, DrawnRow>(
          reusing
            ? [...last.rows].filter(
                ([key, { rowIndex }]) =>
                  !menuRows.has(key) &&
                  rowIndex !== editingRow &&
                  rowIndex !== last.editingRow,
              )
            : [],
        );
        const drawnRows = items.map((rowIndex) => {
          const row = rows.at(rowIndex) as Row;
          const key = keyOf(row);
          const before = reusing ? last.rows.get(key) : undefined;
          const ariaStart = ariaStarts?.at(rowIndex);
          const reused =
            before !== undefined &&
            reusable(row) &&
            before.rowIndex === rowIndex &&
            before.ariaStart === ariaStart &&
            rowIndex !== editingRow &&
            rowIndex !== last?.editingRow &&
            !menuRows.has(key);
          const shown = reused ? before.drawn : drawRow(row, rowIndex);
          rowsNow.set(key, { rowIndex, ariaStart, drawn: shown });
          return shown;
        });
        made.current = {
          others,
          edit,
          menuRow,
          editingRow,
          shownRows,
          rows: rowsNow,
        };
        return drawnRows;
      },
    },
  };
}

export type RowReuse = ReturnType<typeof useRowReuse>["rowReuse"];
