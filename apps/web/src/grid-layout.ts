// SPDX-License-Identifier: Apache-2.0

// Where the shared table's columns sit: how wide each is, which are frozen, and the table's
// sideways scrolling.

import {
  type CSSProperties,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { columnWidthVariable, useColumnWidths } from "./column-widths.ts";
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
import { kindOf, shown } from "./grid-columns.tsx";
import { type DraftLike, draftKind } from "./draft-marks.ts";
import { cellDraft, liveName } from "./grid-drafts.ts";
import type { SelectionGrid } from "./grid-selection.ts";
import classes from "./pages.module.css";
import type { AnyColumn, Column, GridRecord } from "./record-table.ts";
import {
  classMarkChars,
  draftMarkChars,
  factBoxChars,
} from "./status-mark.tsx";
import { valueOrStandIn } from "./table-view.ts";
import { valueStore } from "./value-store.ts";

const widestChars = 30;
// A table's name column starts as wide as the longest name shown with the row's slot, but no wider
// than most full names, so the columns after it get the room; a longer name is cut short, and the
// column can be made wider. A short name still leaves room for a box after it, such as Built in.
const widestNameChars = 24;
const narrowestNameChars = 12;

// How many characters a row's slot takes before its first value: the record's marks, then the first
// value's dot, which hangs back into it.
const slotChars = 2 + draftMarkChars;

// The room on each side of a cell's value.
const cellSides =
  "2 * var(--table-horizontal-spacing, var(--mantine-spacing-sm))";

// A column measured from its values marks them in its characters, so the first column leaves room
// only for the row's controls over it; one set in characters leaves room for the widest mark too.
const firstRoom = (measured: boolean) =>
  `var(${measured ? "--record-controls-room" : "--record-mark-room"}) + var(--row-tick-room, 0px)`;

// How many characters a column fits in its cells and in its header, which CSS turns into its width;
// whether it was measured from its values; and whether a value is cut at the widest a column
// starts.
export interface ColumnWidth {
  cells: number;
  header: number;
  measured: boolean;
  cut: boolean;
}

function nameCellChars(longest: number): number {
  return Math.max(narrowestNameChars, Math.min(longest, widestNameChars));
}

export function columnWidth(
  column: AnyColumn,
  longestText: ReadonlyMap<string, number>,
  // The table's name column, which starts as wide as its names, within limits.
  nameColumn?: string,
): ColumnWidth {
  const measured = column.cellChars === undefined;
  const fits =
    column.cellChars ??
    kindOf(column).width(column, longestText.get(column.key) ?? 0);
  const named = measured && column.key === nameColumn;
  return {
    cells: named ? nameCellChars(fits) : Math.min(fits, widestChars),
    header: Math.min(
      Math.max(
        column.label.length +
          (column.field?.draft ? draftMarkChars : 0) +
          classMarkChars(column.dataClass),
        (liveName(column, "both")?.length ?? 0) + draftMarkChars,
      ),
      widestChars,
    ),
    measured,
    cut: measured && fits > (named ? widestNameChars : widestChars),
  };
}

// A column as the table places it: its key, its width, the width a person set, if any, whether it is
// the first column, which holds the row's slot, or the name column, which is kept to its names, and
// whether it is a live copy beside its column.
export interface PlacedColumn {
  key: string;
  width: ColumnWidth;
  set: number | undefined;
  first: boolean;
  name: boolean;
  copy?: true;
}

// The width a column starts at in CSS: to fit its cells' characters and its header's, or, when set,
// in pixels.
function startingWidth({ width, set, first }: PlacedColumn): string {
  if (set !== undefined) return `${String(set)}px`;
  return `calc(max(${String(width.cells)}ch, ${String(width.header)} * 0.9ch + 1.5rem) + ${cellSides}${
    first ? ` + ${firstRoom(width.measured)}` : ""
  })`;
}

const actionsWidth = `calc(var(--fathom-small-button-size) + ${cellSides})`;

// Which columns take the room the table has to spare, by their place, the row's ⋯ column last: those
// whose values are cut, other than the name column, which is kept to its names; else the ⋯ column,
// or with none, the last column, unless a person set its width.
function spareTakers(
  columns: readonly PlacedColumn[],
  withActions: boolean,
): Set<number> {
  const free = (column: PlacedColumn) =>
    column.set === undefined && !column.name;
  const cut = columns.flatMap((column, index) =>
    free(column) && column.width.cut ? [index] : [],
  );
  if (cut.length > 0) return new Set(cut);
  if (withActions) return new Set([columns.length]);
  const last = columns.at(-1);
  return new Set(last !== undefined && free(last) ? [columns.length - 1] : []);
}

// The widths of a table's columns, then the row's ⋯ column where it has one, as the table's CSS
// variables and each column's own width. Each starts as its values need; the room the table has to
// spare goes to the columns that take it, which never start narrower, since the table is at least as
// wide as its columns start.
export function tableWidths(
  columns: readonly PlacedColumn[],
  withActions: boolean,
): {
  table: CSSProperties;
  columns: { id: string; key: string | undefined; style: CSSProperties }[];
} {
  const takers = spareTakers(columns, withActions);
  const sized = [
    ...columns.map((column) => ({
      id: column.copy ? `${column.key}-live` : column.key,
      key: column.key,
      width: startingWidth(column),
    })),
    ...(withActions
      ? [{ id: "actions", key: undefined, width: actionsWidth }]
      : []),
  ];
  return {
    table: {
      ...Object.fromEntries(
        sized.map(({ width }, index) => [columnWidthVariable(index), width]),
      ),
      minWidth: `max(100%, calc(${sized
        .map((_column, index) => `var(${columnWidthVariable(index)})`)
        .join(" + ")}))`,
    },
    columns: sized.map(({ id, key }, index) => ({
      id,
      key,
      style: {
        width: takers.has(index)
          ? "auto"
          : `var(${columnWidthVariable(index)})`,
      },
    })),
  };
}

function longestTexts<Rec extends GridRecord>(
  columns: readonly Column<Rec>[],
  records: readonly Rec[],
  // The rows shown, which alone set the width of the name column.
  shownRecords: readonly Rec[],
  // The column drawn first, as a list of one, which holds the slot for the record's marks.
  first: readonly string[],
  nameColumn: string | undefined,
): Map<string, number> {
  return new Map(
    columns
      .filter((column) => kindOf(column).measured)
      .map((column) => [
        column.key,
        (first.includes(column.key) ? slotChars : 0) +
          (column.key === nameColumn ? shownRecords : records).reduce(
            (longest, record) =>
              Math.max(
                longest,
                shown(column, valueOrStandIn(column, record)).length +
                  (first.includes(column.key)
                    ? kindChars(record.draft)
                    : cellDraft(record.draft, column)
                      ? draftMarkChars
                      : 0),
              ),
            0,
          ),
      ]),
  );
}

// The characters of the box after a record's first value saying what its draft does, such as Moved.
function kindChars(draft: DraftLike | undefined): number {
  const kind = draft === undefined ? undefined : draftKind(draft);
  return kind === undefined ? 0 : factBoxChars(kind);
}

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
    | "shownRecords"
    | "table"
    | "liveBeside"
    | "withActions"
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
    shownRecords,
    table,
    liveBeside,
    withActions,
  } = grid;
  // No width follows what is typed, so editing never moves the table. Hidden columns are measured
  // too, so one shown again fits what it holds.
  const [longestText] = useState(() =>
    longestTexts(
      allColumns,
      records,
      shownRecords,
      columns.slice(0, 1).map(({ key }) => key),
      table.nameColumn,
    ),
  );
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
    hold: holdMeasuring,
    now: measuredNow,
  } = useMeasured(
    columns
      .map((column) => `${column.key}${liveBeside(column) ? "+" : ""}`)
      .join(" "),
    edges.set,
  );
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
          className: classes.frozen,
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
    view,
    onView,
    measured,
    measuredNow,
    headerCells,
    frozen,
    holdMeasuring,
  });
  const sizes = tableWidths(
    columns.flatMap((column, index) => {
      const live = liveBeside(column);
      const own = {
        key: column.key,
        width: columnWidth(column, longestText, table.nameColumn),
        set: widths.setWidthOf(column.key),
        first: index === 0,
        name: column.key === table.nameColumn,
      };
      return live
        ? [
            own,
            {
              ...own,
              width: columnWidth(live, longestText),
              first: false,
              name: false,
              copy: true,
            },
          ]
        : [own];
    }),
    withActions,
  );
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
