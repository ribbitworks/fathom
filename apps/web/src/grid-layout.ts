// SPDX-License-Identifier: Apache-2.0

// Where the shared table's columns sit: how wide each is, which are frozen, and the table's
// sideways scrolling.

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useColumnWidths } from "./column-widths.ts";
import {
  type ScrollEdges,
  cellKey,
  frozenByDefault,
  frozenLayout,
  frozenLeft,
  sameEdges,
  scrollBesideFrozen,
  useMeasured,
} from "./frozen-columns.ts";
import type { SelectionGrid } from "./grid-selection.ts";
import { recordTableClasses } from "./page-styles.ts";
import type { GridRecord } from "./record-table.ts";
import {
  longestTexts,
  placedColumns,
  tableWidths,
  widthsKey,
} from "./table-widths.ts";
import { charsFontsLoading } from "./text-width.ts";
import { valueStore } from "./value-store.ts";

// The table's sideways scrolling, for what a page shows above it that follows it, such as a strip:
// the box that scrolls, once drawn, how far its frozen columns reach, and scrolling a column to just
// after them.
export interface TableScroll {
  box: () => HTMLDivElement | null;
  frozenWidth: number;
  scrollTo: (column: string) => void;
}

export const TableScrolling = createContext<TableScroll | undefined>(undefined);

// The scrolling of the table drawing what is above it, which only a table draws.
export function useTableScroll(): TableScroll {
  const scroll = useContext(TableScrolling);
  if (scroll === undefined) {
    throw new Error(
      "Only what a table draws above itself follows its scrolling.",
    );
  }
  return scroll;
}

export function useGridLayout<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    SelectionGrid<Rec, Change, Request>,
    | "onView"
    | "opensAtColumn"
    | "linkedColumn"
    | "allColumns"
    | "columns"
    | "view"
    | "records"
    | "liveBeside"
    | "withActions"
    | "table"
  >,
) {
  const {
    onView,
    opensAtColumn,
    linkedColumn,
    allColumns,
    columns,
    view,
    records,
    liveBeside,
    withActions,
    table,
  } = grid;
  const { nameColumn } = table;
  // A row's name cell shows its details button, where the table has details, and its ⋯.
  const rowActions = {
    actions: withActions,
    controls: Number(table.showDetails !== undefined) + Number(withActions),
  };
  // No width follows what is typed, so editing never moves the table: each column is measured once,
  // as the table opens or as the column is added, such as once a plan has loaded. Hidden columns are
  // measured too, so one shown again fits what it holds.
  const [opened] = useState(() => ({ columns: allColumns, records }));
  const [longestText, setLongestText] = useState(() =>
    longestTexts(opened.columns, opened.records, nameColumn),
  );
  const added = allColumns.filter(
    ({ key, cellChars }) => cellChars === undefined && !longestText.has(key),
  );
  if (added.length > 0) {
    setLongestText(
      new Map([...longestText, ...longestTexts(added, records, nameColumn)]),
    );
  }
  // Measured in the font standing in while the app's fonts load, so measured again once they have.
  useEffect(() => {
    void charsFontsLoading()?.then(() => {
      setLongestText(longestTexts(opened.columns, opened.records, nameColumn));
    });
  }, [opened, nameColumn]);
  // Whether the table has columns out of view to either side: those to its left once scrolled
  // sideways, which the frozen columns' edge shows with a shadow, or else a fade, and those to its
  // right, which a fade shows.
  // Kept apart from the table's state, so reaching an end redraws only the marks, not every row.
  const [edges] = useState(() =>
    valueStore<ScrollEdges>(sameEdges, { before: false, after: false }),
  );
  // Each column's header cells: its own, and any live copy beside it.
  const headerCells = columns.map((column) => (liveBeside(column) ? 2 : 1));
  const {
    scrollRef,
    box,
    boxRef,
    measured,
    update: measureAgain,
    hold: holdMeasuring,
    now: measuredNow,
  } = useMeasured(edges.set);
  const frozenAsked = Math.min(view.frozen ?? frozenByDefault, columns.length);
  const frozen = frozenLayout(measured, headerCells, frozenAsked);
  // Held from the table's first drawing, so the page can let the link go at once.
  const [linkedAtFirst] = useState(linkedColumn?.key);
  const onLinkedOpened = linkedColumn?.onOpened;
  useEffect(() => {
    onLinkedOpened?.();
  }, [onLinkedOpened]);
  const scrolledTo = opensAtColumn ?? linkedAtFirst;
  const openedAtColumn = useRef(false);
  useLayoutEffect(() => {
    if (scrolledTo === undefined || openedAtColumn.current) return;
    const scroll = scrollBesideFrozen(
      frozen,
      columns.findIndex(({ key }) => key === scrolledTo),
    );
    if (scroll === undefined || measured.widths.length === 0) return;
    openedAtColumn.current = true;
    (scrollRef.current as HTMLDivElement).scrollLeft = scroll;
  });
  // The columns and where the frozen ones sit as last drawn, so scrolling to a column from above the
  // table needs nothing new from each drawing.
  const placing = useRef({ frozen, columns });
  useLayoutEffect(() => {
    placing.current = { frozen, columns };
  });
  const [scrolling] = useState(() => ({
    box: () => scrollRef.current,
    scrollTo: (key: string) => {
      const { frozen: frozenNow, columns: columnsNow } = placing.current;
      const scroll = scrollBesideFrozen(
        frozenNow,
        columnsNow.findIndex((column) => column.key === key),
      );
      // A column not shown, such as one hidden, leaves the table where it is.
      if (scroll !== undefined) {
        (scrollRef.current as HTMLDivElement).scrollLeft = scroll;
      }
    },
  }));
  const frozenWidth = frozen.width;
  const tableScroll = useMemo<TableScroll>(
    () => ({ ...scrolling, frozenWidth }),
    [scrolling, frozenWidth],
  );
  // Where a frozen column's cell, or its live copy's, sits, or nothing for a column not frozen.
  const frozenCell = (index: number, copy = 0) =>
    index < frozen.frozen
      ? {
          className: recordTableClasses.frozen,
          style: { left: `var(${frozenLeft(cellKey(index, copy))})` },
        }
      : { className: "", style: undefined };
  const frozenView = (count: number) =>
    count === frozenByDefault ? undefined : count;
  const freeze = (count: number) => {
    onView({ ...view, frozen: frozenView(count) });
  };
  // The table's panel, holding its columns and where its frozen columns sit.
  const panelRef = useRef<HTMLDivElement>(null);
  const widths = useColumnWidths({
    panelRef,
    columns,
    view,
    onView,
    measured,
    measuredNow,
    headerCells,
    frozen,
    holdMeasuring,
  });
  // Worked out again only when what they read changes, never for a drawing that changes none of
  // it, such as one for a row pointed at or a panel opened.
  const startingKey = widthsKey(
    columns,
    liveBeside,
    { view: view.widths, kept: widths.kept },
    rowActions,
  );
  const sizes = useMemo(
    () =>
      tableWidths(
        placedColumns(columns, {
          longestText,
          nameColumn,
          liveBeside,
          setWidthOf: (key, id) =>
            widths.setWidthOf(key) ??
            widths.kept.find((one) => one.id === id)?.width,
        }),
        rowActions,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key holds all the widths read from the columns, the view and the row's actions, which are made again on each drawing
    [startingKey, longestText, nameColumn],
  );
  // A width set or reset may leave the table as wide as it was, which nothing else would see.
  useLayoutEffect(measureAgain, [measureAgain, sizes]);
  return {
    sizes,
    edges,
    scrollRef,
    box,
    boxRef,
    measured,
    frozenAsked,
    frozen,
    linkedAtFirst,
    tableScroll,
    frozenCell,
    frozenView,
    freeze,
    panelRef,
    widths,
  };
}

export type LayoutGrid<Rec extends GridRecord, Change, Request> = SelectionGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof useGridLayout<Rec, Change, Request>>;
