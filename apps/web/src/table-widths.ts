// SPDX-License-Identifier: Apache-2.0

// How wide a table's columns start, from what they hold, and which of them take the room the table
// has to spare.

import type { CSSProperties } from "react";
import { columnWidthVariable } from "./column-widths.ts";
import { kindOf, shown } from "./grid-columns.tsx";
import { cellDraft, liveName } from "./grid-drafts.ts";
import type { AnyColumn, Column, GridRecord } from "./record-table.ts";
import {
  classMarkChars,
  draftBoxChars,
  draftMarkChars,
} from "./status-mark.tsx";
import { valueOrStandIn } from "./table-view.ts";
import { textChars } from "./text-width.ts";

const widestChars = 30;
// A table's name column starts as wide as its longest name with that name's marks, but no wider than
// most full names, so the columns after it get the room; a longer name is cut short, and the column
// can be made wider. A short name still leaves room for a box after it, such as Built in.
const widestNameChars = 24;
const narrowestNameChars = 12;

// A row's slot before its first value: the record's marks, then the first value's dot, which hangs
// back into it.
export const rowSlotChars = 2 + draftMarkChars;

// A header's label is smaller than a cell's text, so each of its characters is 0.9 of one, and has
// room beside it for its sort and filter marks.
const headerCharScale = 0.9;
const headerMarksChars = 3;

const cellSides =
  "2 * var(--table-horizontal-spacing, var(--mantine-spacing-sm))";

// The longest a column's cells hold, in characters, drawn first, after the row's slot, or later. A
// kind whose width is measured from its values counts their marks too; any other counts the words
// alone, as its own width leaves out their marks.
export interface LongestText {
  first: number;
  later: number;
}

// `countsMarks` is false for a column whose characters leave its cells' marks out, which the first
// column then makes room for beside them. `cutBy` is how many characters its longest cell holds
// beyond what the column, or its header, starts wide enough for.
export interface ColumnWidth {
  cells: number;
  header: number;
  countsMarks: boolean;
  cutBy: number;
}

function longestIn<Rec extends GridRecord>(
  column: Column<Rec>,
  records: readonly Rec[],
  measure: (text: string) => number,
): LongestText {
  const counted = kindOf(column).measured;
  const longest = records.reduce(
    (most, record) => {
      const words = measure(shown(column, valueOrStandIn(column, record)));
      if (!counted) {
        return {
          first: Math.max(most.first, words),
          later: Math.max(most.later, words),
        };
      }
      const marked =
        words +
        classMarkChars(column.recordClass?.(record)) +
        (column.trailingChars?.(record) ?? 0);
      return {
        first: Math.max(most.first, marked + draftBoxChars(record.draft)),
        later: Math.max(
          most.later,
          marked + (cellDraft(record.draft, column) ? draftMarkChars : 0),
        ),
      };
    },
    { first: 0, later: 0 },
  );
  return { first: Math.ceil(longest.first), later: Math.ceil(longest.later) };
}

// The longest each column's cells hold, among every record the table holds, so the widths never
// depend on the search or filters a page opens with, measured as drawn. A column set in characters
// needs none.
export function longestTexts<Rec extends GridRecord>(
  columns: readonly Column<Rec>[],
  records: readonly Rec[],
  measure: (text: string) => number = textChars,
): Map<string, LongestText> {
  return new Map(
    columns
      .filter((column) => column.cellChars === undefined)
      .map((column) => [column.key, longestIn(column, records, measure)]),
  );
}

function nameCellChars(longest: number): number {
  return Math.max(narrowestNameChars, Math.min(longest, widestNameChars));
}

const headerChars = (header: number) =>
  header * headerCharScale + headerMarksChars;

export function columnWidth(
  column: AnyColumn,
  longestText: ReadonlyMap<string, LongestText>,
  { first = false, name = false }: { first?: boolean; name?: boolean } = {},
): ColumnWidth {
  const longest = longestText.get(column.key);
  const holds = (first ? longest?.first : longest?.later) ?? 0;
  const fits = column.cellChars ?? kindOf(column).width(column, holds);
  const cells =
    name && column.cellChars === undefined
      ? nameCellChars(fits)
      : Math.min(fits, widestChars);
  const header = Math.min(
    Math.max(
      column.label.length +
        (column.field?.draft ? draftMarkChars : 0) +
        classMarkChars(column.dataClass),
      (liveName(column, "both")?.length ?? 0) + draftMarkChars,
    ),
    widestChars,
  );
  return {
    cells,
    header,
    countsMarks: column.cellChars === undefined && kindOf(column).measured,
    cutBy: Math.max(0, holds - Math.max(cells, headerChars(header))),
  };
}

// A column as the table places it. The first holds the row's slot, and the name column the row's
// controls; a live copy stands beside its column.
export interface PlacedColumn {
  key: string;
  width: ColumnWidth;
  set: number | undefined;
  first: boolean;
  name: boolean;
  copy?: true;
}

export function placedColumns<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  {
    longestText,
    nameColumn,
    liveBeside,
    setWidthOf,
  }: {
    longestText: ReadonlyMap<string, LongestText>;
    nameColumn: string | undefined;
    liveBeside: (column: Column<Rec, Change>) => AnyColumn | undefined;
    setWidthOf: (key: string) => number | undefined;
  },
): PlacedColumn[] {
  return columns.flatMap((column, index) => {
    const place = { first: index === 0, name: column.key === nameColumn };
    const own: PlacedColumn = {
      key: column.key,
      width: columnWidth(column, longestText, place),
      set: setWidthOf(column.key),
      ...place,
    };
    const live = liveBeside(column);
    return live === undefined
      ? [own]
      : [
          own,
          {
            ...own,
            width: columnWidth(live, longestText),
            first: false,
            name: false,
            copy: true,
          },
        ];
  });
}

// What a table draws beside its columns: the row's ⋯ column, and as many controls as a row's name
// cell shows at most.
export interface RowActions {
  actions: boolean;
  controls: number;
}

// Everything a table's widths read from its columns, their live copies, the widths set and its
// row's actions, so a table works them out again only when one of them changes. A kind whose
// width its values don't set gives it alone, such as a list column's longest choice.
export function widthsKey<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  liveBeside: (column: Column<Rec, Change>) => AnyColumn | undefined,
  setWidths: Readonly<Record<string, number>> | undefined,
  rowActions: RowActions,
): string {
  const read = (column: AnyColumn) => {
    const kind = kindOf(column);
    return [
      column.key,
      column.kind,
      column.cellChars,
      column.label,
      column.dataClass,
      column.field?.draft !== undefined,
      liveName(column, "both"),
      kind.measured ? null : kind.width(column, 0),
    ];
  };
  return JSON.stringify([
    rowActions,
    setWidths,
    columns.map((column) => {
      const live = liveBeside(column);
      return [read(column), live === undefined ? null : read(live)];
    }),
  ]);
}

// The room beside a column's characters: the first's for a row's tick, its slot, and for its marks
// where its characters leave them out, a room wide enough for the row's controls too; else the name
// column's for the row's controls over it.
function roomBeside(
  { width, first, name }: PlacedColumn,
  controls: number,
): string[] {
  const markRoom = first && !width.countsMarks;
  return [
    ...(first ? ["var(--row-tick-room, 0px)"] : []),
    ...(first && width.countsMarks ? [`${String(rowSlotChars)}ch`] : []),
    ...(markRoom ? ["var(--record-mark-room)"] : []),
    ...(name && !markRoom && controls > 0 ? ["var(--name-controls-room)"] : []),
  ];
}

// The width a column starts at in CSS: to fit its cells' characters and its header's, or, when set,
// in pixels.
function startingWidth(column: PlacedColumn, controls: number): string {
  const { width, set } = column;
  if (set !== undefined) return `${String(set)}px`;
  return `calc(${[
    `max(${String(width.cells)}ch, ${String(width.header)} * ${String(headerCharScale)}ch + ${String(headerMarksChars)}ch)`,
    cellSides,
    ...roomBeside(column, controls),
  ].join(" + ")})`;
}

const actionsWidth = `calc(var(--fathom-small-button-size) + ${cellSides})`;

// One column takes it all, so none ends narrower than it starts, and it comes after every column
// whose width a person set, so their edges stay where they were dragged to. The name column is kept
// to its names. Else the column after the last takes it: the ⋯ column, or an empty one in a table
// without, which is never set or dragged.
function spareTaker(columns: readonly PlacedColumn[]): number {
  const afterSet = columns.findLastIndex(({ set }) => set !== undefined) + 1;
  const mostCut = columns.reduce<{ index: number; by: number } | undefined>(
    (most, column, index) =>
      index >= afterSet && !column.name && column.width.cutBy > (most?.by ?? 0)
        ? { index, by: column.width.cutBy }
        : most,
    undefined,
  );
  return mostCut?.index ?? columns.length;
}

// The widths of a table's columns, then the row's ⋯ column, or an empty one, as the table's CSS
// variables and each column's own width.
export function tableWidths(
  columns: readonly PlacedColumn[],
  { actions, controls }: RowActions,
): {
  table: CSSProperties;
  columns: { id: string; key: string | undefined; style: CSSProperties }[];
} {
  const taker = spareTaker(columns);
  const sized = [
    ...columns.map((column) => ({
      id: column.copy ? `${column.key}-live` : column.key,
      key: column.key,
      width: startingWidth(column, controls),
    })),
    actions
      ? { id: "actions", key: undefined, width: actionsWidth }
      : { id: "filler", key: undefined, width: "0px" },
  ];
  return {
    table: {
      "--row-controls-count": String(controls),
      ...Object.fromEntries(
        sized.map(({ width }, index) => [columnWidthVariable(index), width]),
      ),
      minWidth: `max(100%, calc(${sized
        .map((_column, index) => `var(${columnWidthVariable(index)})`)
        .join(" + ")}))`,
    } as CSSProperties,
    columns: sized.map(({ id, key }, index) => ({
      id,
      key,
      style: {
        width: index === taker ? "auto" : `var(${columnWidthVariable(index)})`,
      },
    })),
  };
}
