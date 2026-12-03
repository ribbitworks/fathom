// SPDX-License-Identifier: Apache-2.0

// Reusing the shared table's drawn rows while only an edit, an open menu or the record selected
// changes, so a cell's editor, a row's menu or a record's details opening or closing draws again
// only the rows it touches, not every row of a long table.

import { type ReactNode, useCallback, useRef } from "react";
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

// The record whose details are open beside the table, whose row alone marks it.
const selectedKey = "selected";

const selectedOf = (sources: object): string | undefined =>
  (sources as { selected?: string | undefined }).selected;

interface DrawnRow {
  rowIndex: number;
  // The record the row draws, if any.
  id: string | undefined;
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
  selected: string | undefined;
  editingRow: number | undefined;
  // The rows drawn, by index, as a table drawing only those in view moves them.
  shownRows: string;
  rows: Map<string, DrawnRow>;
}

// Each drawing by the lines it gave, so the one React puts on screen is known from its lines.
const drawings = new WeakMap<readonly ReactNode[][], Drawn>();

function inputsOf(
  sources: object,
  state: object,
): Pick<Drawn, "others" | "edit"> {
  const entries: [string, unknown][] = [
    ...Object.entries(sources)
      .filter(([key]) => key !== selectedKey)
      .map(([key, value]): [string, unknown] => [`sources.${key}`, value]),
    ...Object.entries(state).filter(([key]) => key !== menuKey),
    // Neither a handler nor a prop not given, which a handler given in its place doesn't change.
  ].filter(([, value]) => typeof value !== "function" && value !== undefined);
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

// Rows are reused only when the edit, the row whose menu is open, the record selected or the rows in
// view have changed and nothing else has, so a page drawing the table again, with whatever its cells
// read, draws every row. The rows those touch, before and now, are always drawn again, as are new
// rows. A reused row keeps the event handlers it was drawn with, which is safe as it is never one of
// those: each handler asks about the edit only for its own cell, or for a new row. Each drawing is
// compared with the last one put on screen, not the last one made, as React may make one twice, as
// in development.
export function useRowReuse(state: object) {
  const drawn = useRef<Drawn>(undefined);
  const onShown = useCallback((lines: readonly ReactNode[][]) => {
    drawn.current = drawings.get(lines);
  }, []);
  return {
    rowReuse: {
      // Told which lines are on screen, by the part drawing those in view, which draws again without
      // the table as it scrolls.
      onShown,
      draw: <Row>(
        sources: object,
        rows: readonly Row[],
        keyOf: (row: Row) => string,
        reusable: (row: Row) => boolean,
        editingRow: number | undefined,
        drawRow: (row: Row, rowIndex: number) => ReactNode[],
        // Each row's first row index, as assistive technology hears it, and the rows drawn, by
        // index, where the table draws only those in view; all of them otherwise.
        // And the record a row draws, if any, so the rows of a record selected or no longer selected
        // are drawn again.
        drawing: {
          ariaStarts?: readonly number[];
          items?: readonly number[];
          idOf?: (row: Row) => string | undefined;
        } = {},
      ): ReactNode[][] => {
        const { others, edit } = inputsOf(sources, state);
        const menuRow = openMenuKey(state);
        const selected = selectedOf(sources);
        const {
          ariaStarts,
          items = rows.map((_, index) => index),
          idOf = () => undefined,
        } = drawing;
        const shownRows = items.join(" ");
        const last = drawn.current;
        const reusing =
          last !== undefined &&
          sameInputs(last.others, others) &&
          (!sameInputs(last.edit, edit) ||
            last.menuRow !== menuRow ||
            last.selected !== selected ||
            last.shownRows !== shownRows);
        // The rows a menu opened or closed on, drawn again as it shows or goes.
        const menuRows = new Set([last?.menuRow, menuRow]);
        // The records selected before and now, whose rows are marked or unmarked.
        const selectedRows = new Set(
          last?.selected === selected ? [] : [last?.selected, selected],
        );
        const touched = (key: string, id: string | undefined) =>
          menuRows.has(key) || (id !== undefined && selectedRows.has(id));
        // Rows not drawn this time are kept, as they were drawn, for scrolling back to them, but
        // for those a menu or an edit leaves out of date.
        const rowsNow = new Map<string, DrawnRow>(
          reusing
            ? [...last.rows].filter(
                ([key, { rowIndex, id }]) =>
                  !touched(key, id) &&
                  rowIndex !== editingRow &&
                  rowIndex !== last.editingRow,
              )
            : [],
        );
        const drawnRows = items.map((rowIndex) => {
          const row = rows.at(rowIndex) as Row;
          const key = keyOf(row);
          const id = idOf(row);
          const before = reusing ? last.rows.get(key) : undefined;
          const ariaStart = ariaStarts?.at(rowIndex);
          const reused =
            before !== undefined &&
            reusable(row) &&
            before.rowIndex === rowIndex &&
            before.ariaStart === ariaStart &&
            rowIndex !== editingRow &&
            rowIndex !== last?.editingRow &&
            !touched(key, id);
          const shown = reused ? before.drawn : drawRow(row, rowIndex);
          rowsNow.set(key, { rowIndex, id, ariaStart, drawn: shown });
          return shown;
        });
        drawings.set(drawnRows, {
          others,
          edit,
          menuRow,
          selected,
          editingRow,
          shownRows,
          rows: rowsNow,
        });
        return drawnRows;
      },
    },
  };
}

export type RowReuse = ReturnType<typeof useRowReuse>["rowReuse"];
