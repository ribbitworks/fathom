// SPDX-License-Identifier: Apache-2.0

// How wide a table's columns start, from what they hold, and which of them take the room the table
// has to spare.

import type { CSSProperties } from "react";
import { columnWidthVariable } from "./column-widths.ts";
import { type DraftLike, draftKind } from "./draft-marks.ts";
import { kindOf, shown } from "./grid-columns.tsx";
import { cellDraft, liveName } from "./grid-drafts.ts";
import type { AnyColumn, Column, GridRecord } from "./record-table.ts";
import {
  classMarkChars,
  draftMarkChars,
  factBoxChars,
} from "./status-mark.tsx";
import { valueOrStandIn } from "./table-view.ts";

const widestChars = 30;
// A table's name column starts as wide as its longest name with that name's marks, but no wider than
// most full names, so the columns after it get the room; a longer name is cut short, and the column
// can be made wider. A short name still leaves room for a box after it, such as Built in.
const widestNameChars = 24;
const narrowestNameChars = 12;

// A row's slot before its first value: the record's marks, then the first value's dot, which hangs
// back into it.
const slotChars = 2 + draftMarkChars;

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
// beyond what the column starts wide enough for.
export interface ColumnWidth {
  cells: number;
  header: number;
  countsMarks: boolean;
  cutBy: number;
}

// The characters of the box after a record's first value saying what its draft does, such as Moved.
function draftBoxChars(draft: DraftLike | undefined): number {
  const kind = draft === undefined ? undefined : draftKind(draft);
  return kind === undefined ? 0 : factBoxChars(kind);
}

function longestIn<Rec extends GridRecord>(
  column: Column<Rec>,
  records: readonly Rec[],
): LongestText {
  const counted = kindOf(column).measured;
  const longest = records.reduce(
    (most, record) => {
      const words = shown(column, valueOrStandIn(column, record)).length;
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
  return {
    first: (counted ? slotChars : 0) + longest.first,
    later: longest.later,
  };
}

// The longest each column's cells hold, among every record the table holds, so the widths never
// depend on the search or filters a page opens with. A column set in characters needs none.
export function longestTexts<Rec extends GridRecord>(
  columns: readonly Column<Rec>[],
  records: readonly Rec[],
): Map<string, LongestText> {
  return new Map(
    columns
      .filter((column) => column.cellChars === undefined)
      .map((column) => [column.key, longestIn(column, records)]),
  );
}

function nameCellChars(longest: number): number {
  return Math.max(narrowestNameChars, Math.min(longest, widestNameChars));
}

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
  return {
    cells,
    header: Math.min(
      Math.max(
        column.label.length +
          (column.field?.draft ? draftMarkChars : 0) +
          classMarkChars(column.dataClass),
        (liveName(column, "both")?.length ?? 0) + draftMarkChars,
      ),
      widestChars,
    ),
    countsMarks: column.cellChars === undefined && kindOf(column).measured,
    cutBy: Math.max(0, holds - cells),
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

// Everything a table's widths read from its columns, their live copies, the widths set and its ⋯
// column, so a table works them out again only when one of them changes.
export function widthsKey<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  liveBeside: (column: Column<Rec, Change>) => AnyColumn | undefined,
  setWidths: Readonly<Record<string, number>> | undefined,
  withActions: boolean,
): string {
  const read = (column: AnyColumn) => [
    column.key,
    column.kind,
    column.cellChars,
    column.label,
    column.dataClass,
    column.field?.draft !== undefined,
    liveName(column, "both"),
    column.choices.map(({ label }) => label),
  ];
  return JSON.stringify([
    withActions,
    setWidths,
    columns.map((column) => {
      const live = liveBeside(column);
      return [read(column), live === undefined ? null : read(live)];
    }),
  ]);
}

// The room beside a column's characters: the first's for a row's tick, and for its marks where its
// characters leave them out, a room wide enough for the row's controls too; else the name column's
// for the row's controls over it.
function roomBeside({ width, first, name }: PlacedColumn): string[] {
  const markRoom = first && !width.countsMarks;
  return [
    ...(first ? ["var(--row-tick-room, 0px)"] : []),
    ...(markRoom ? ["var(--record-mark-room)"] : []),
    ...(name && !markRoom ? ["var(--row-controls-room)"] : []),
  ];
}

// The width a column starts at in CSS: to fit its cells' characters and its header's, whose label is
// smaller and has its sort and filter marks beside it, or, when set, in pixels.
function startingWidth(column: PlacedColumn): string {
  const { width, set } = column;
  if (set !== undefined) return `${String(set)}px`;
  return `calc(${[
    `max(${String(width.cells)}ch, ${String(width.header)} * 0.9ch + 1.5rem)`,
    cellSides,
    ...roomBeside(column),
  ].join(" + ")})`;
}

const actionsWidth = `calc(var(--fathom-small-button-size) + ${cellSides})`;

// One column takes it all, so none ends narrower than it starts, and it comes after every column
// whose width a person set, so their edges stay where they were dragged to. The name column is kept
// to its names.
function spareTaker(
  columns: readonly PlacedColumn[],
  withActions: boolean,
): number | undefined {
  const afterSet = columns.findLastIndex(({ set }) => set !== undefined) + 1;
  const mostCut = columns.reduce<{ index: number; by: number } | undefined>(
    (most, column, index) =>
      index >= afterSet && !column.name && column.width.cutBy > (most?.by ?? 0)
        ? { index, by: column.width.cutBy }
        : most,
    undefined,
  );
  if (mostCut !== undefined) return mostCut.index;
  if (withActions) return columns.length;
  const last = columns.at(-1);
  return last !== undefined && last.set === undefined && !last.name
    ? columns.length - 1
    : undefined;
}

// The widths of a table's columns, then the row's ⋯ column where it has one, as the table's CSS
// variables and each column's own width.
export function tableWidths(
  columns: readonly PlacedColumn[],
  withActions: boolean,
): {
  table: CSSProperties;
  columns: { id: string; key: string | undefined; style: CSSProperties }[];
} {
  const taker = spareTaker(columns, withActions);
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
        width: index === taker ? "auto" : `var(${columnWidthVariable(index)})`,
      },
    })),
  };
}
