// SPDX-License-Identifier: Apache-2.0

// The widths people set a table's columns to, which the view keeps, from the keyboard, a column's
// menu, or a drag of its header's edge.

import { type RefObject, useRef, useState } from "react";
import {
  type FrozenLayout,
  frozenVariables,
  frozenWidened,
  type Measured,
  widestFrozen,
} from "./frozen-columns.ts";
import type { DragPoint } from "./resize-edge.tsx";
import { type View, widthStep, widthWithin, withWidth } from "./table-view.ts";

// The CSS variable on the table holding a column's width, by its place among the table's columns,
// so a drag can change it in place.
export const columnWidthVariable = (index: number) =>
  `--column-width-${String(index)}`;

interface Drag {
  // Where the edge was pressed across the page, the column's width then, the table measured then,
  // and the width it is dragged to, if any.
  from: number;
  start: number;
  measured: Measured;
  width?: number;
  // The columns whose widths the drag changes in place, with their own: the column taking the room
  // to spare, where it isn't after the one dragged, and the last column, which takes it instead.
  held?: [HTMLTableColElement, string][];
  // The column before the one dragged that took the room to spare, as wide as it was.
  taker?: Taker | undefined;
}

interface Taker {
  // The column's, or its live copy's, with the key they share.
  id: string;
  key: string;
  width: number;
}

// A width a column that took the room to spare keeps, so no edge moves once a column after it is
// set: for as long as that column, `by`, stays as wide as it was set, `at`. It is the window's own,
// so the table keeps it, never the view.
export interface KeptWidth extends Taker {
  by: string;
  at: number;
}

export interface ColumnWidths {
  // The width set for a column, or none while it fits what it holds.
  setWidthOf: (key: string) => number | undefined;
  // The widths kept for columns before those set.
  kept: readonly KeptWidth[];
  canWiden: (key: string, index: number) => boolean;
  canNarrow: (key: string, index: number) => boolean;
  // Makes a column a step wider, 1, or narrower, -1.
  step: (key: string, index: number, step: number) => void;
  reset: (key: string) => void;
  // Whether a column's edge is being dragged, during which its header must not be dragged too.
  resizing: () => boolean;
  // What a column's edge does as it is dragged or double-clicked.
  edge: (
    key: string,
    index: number,
  ) => {
    onStart: (edge: HTMLElement, at: DragPoint) => void;
    onDrag: (at: DragPoint) => void;
    onEnd: () => void;
    onReset: () => void;
  };
}

export function useColumnWidths({
  panelRef,
  view,
  onView,
  measured,
  measuredNow,
  headerCells,
  frozen,
  holdMeasuring,
}: {
  // The table's panel, holding its columns and where its frozen columns sit, as CSS variables.
  panelRef: RefObject<HTMLDivElement | null>;
  view: View;
  onView: (view: View) => void;
  measured: Measured;
  // The table measured as it is now, since the measure kept for drawing may lag its width.
  measuredNow: () => Measured;
  // Each column's header cells: its own, and any live copy beside it.
  headerCells: readonly number[];
  frozen: FrozenLayout;
  // Stops measuring the table while a drag moves it, and measures it again once it ends.
  holdMeasuring: (held: boolean) => void;
}): ColumnWidths {
  const drag = useRef<Drag>(undefined);
  const setWidths = new Map(Object.entries(view.widths ?? {}));
  const setWidthOf = (key: string) => setWidths.get(key);
  const [everKept, setKept] = useState<readonly KeptWidth[]>([]);
  const kept = everKept.filter(({ by, at }) => setWidthOf(by) === at);
  // A width the column may take: a frozen column only as wide as keeps the frozen columns within
  // their share of the table, as last drawn, or as it is now while it is being changed.
  const widthFor = (index: number, wanted: number, measure = measured) =>
    widthWithin(wanted, widestFrozen(measure, headerCells, frozen, index));
  const shownWidth = (index: number) =>
    measured.widths.at(
      headerCells.slice(0, index).reduce((total, cells) => total + cells, 0),
    ) ?? 0;
  const widthOf = (key: string, index: number) =>
    setWidthOf(key) ?? shownWidth(index);
  const columnElements = () => [
    ...(panelRef.current as HTMLDivElement).querySelectorAll("col"),
  ];
  // The column before this one taking the room to spare, as wide as it is, which keeps that width
  // once this one's is set, so no edge before this one's moves.
  const takerBefore = (key: string): Taker | undefined => {
    const elements = columnElements();
    const taker = elements
      .slice(
        0,
        elements.findIndex((element) => element.dataset.column === key),
      )
      .find((element) => element.style.width === "auto");
    return taker === undefined
      ? undefined
      : {
          id: taker.dataset.placed as string,
          key: taker.dataset.column as string,
          width: taker.getBoundingClientRect().width,
        };
  };
  const setWidth = (key: string, width: number, taker: Taker | undefined) => {
    setKept([
      ...kept
        .filter((one) => one.key !== key)
        .map((one) => (one.by === key ? { ...one, at: width } : one)),
      ...(taker === undefined ? [] : [{ ...taker, by: key, at: width }]),
    ]);
    onView(withWidth(view, key, width));
  };
  const reset = (key: string) => {
    setKept(kept.filter((one) => one.key !== key && one.by !== key));
    onView(withWidth(view, key, undefined));
  };
  const showDragged = (
    current: Drag,
    key: string,
    index: number,
    width: number,
  ) => {
    const panel = panelRef.current as HTMLDivElement;
    const table = panel.querySelector("table") as HTMLTableElement;
    const elements = columnElements();
    // The room to spare goes to the last column while the edge is dragged, so the edge stays under
    // the pointer, the column that took it held as wide as it was.
    if (current.held === undefined) {
      current.taker = takerBefore(key);
      const draggedAt = elements.findLastIndex(
        (columnElement) => columnElement.dataset.column === key,
      );
      const taker = elements
        .slice(0, draggedAt + 1)
        .find((columnElement) => columnElement.style.width === "auto");
      const last = elements.at(-1) as HTMLTableColElement;
      current.held =
        taker === undefined
          ? []
          : [
              [taker, taker.style.width],
              [last, last.style.width],
            ];
      if (taker !== undefined) {
        taker.style.width = `${String(taker.getBoundingClientRect().width)}px`;
        last.style.width = "auto";
      }
    }
    for (const [place, columnElement] of elements.entries()) {
      if (columnElement.dataset.column === key) {
        const variable = columnWidthVariable(place);
        table.style.setProperty(variable, `${String(width)}px`);
        columnElement.style.width = `var(${variable})`;
      }
    }
    const variables = frozenVariables(
      frozenWidened(frozen, headerCells, index, width - shownWidth(index)),
    );
    for (const [name, value] of Object.entries(variables)) {
      panel.style.setProperty(name, value);
    }
  };
  return {
    setWidthOf,
    kept,
    canWiden: (key, index) => widthOf(key, index) < widthFor(index, Infinity),
    canNarrow: (key, index) => widthOf(key, index) > widthWithin(0),
    step: (key, index, step) => {
      setWidth(
        key,
        widthFor(index, widthOf(key, index) + step * widthStep, measuredNow()),
        takerBefore(key),
      );
    },
    reset,
    resizing: () => drag.current !== undefined,
    edge: (key, index) => ({
      onStart: (edge, { x }) => {
        holdMeasuring(true);
        // The edge sits in the column's header cell.
        const cell = edge.parentElement as HTMLElement;
        drag.current = {
          from: x,
          start: cell.getBoundingClientRect().width,
          measured: measuredNow(),
        };
      },
      onDrag: ({ x }) => {
        // A drag moves only once it has started.
        const current = drag.current as Drag;
        current.width = widthFor(
          index,
          current.start + x - current.from,
          current.measured,
        );
        showDragged(current, key, index, current.width);
      },
      onEnd: () => {
        const ended = drag.current as Drag;
        drag.current = undefined;
        // React writes only the styles whose values it last drew have changed, so the columns the
        // drag changed in place go back to those first.
        for (const [columnElement, own] of ended.held ?? []) {
          columnElement.style.width = own;
        }
        if (ended.width !== undefined) setWidth(key, ended.width, ended.taker);
        holdMeasuring(false);
      },
      onReset: () => {
        reset(key);
      },
    }),
  };
}
