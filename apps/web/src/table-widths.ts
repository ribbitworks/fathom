// SPDX-License-Identifier: Apache-2.0

// How wide a table's columns start, from what they hold, and which of them take the room the table
// has to spare.

import type { CSSProperties } from "react";
import { colouredChoices } from "./cell-kinds.tsx";
import { colouredNameChars } from "./colour-swatch.tsx";
import { columnWidthVariable, type KeptWidth } from "./column-widths.ts";
import { frozenShare } from "./frozen-columns.ts";
import { kindOf, shown } from "./grid-columns.tsx";
import {
  cellDraft,
  liveName,
  markedFor,
  markingDraftOf,
} from "./grid-drafts.ts";
import {
  type AnyColumn,
  type Column,
  colourOf,
  type GridRecord,
} from "./record-table.ts";
import {
  classMarkChars,
  draftBoxChars,
  draftMarkChars,
  factBoxChars,
} from "./status-mark.tsx";
import { valueOrStandIn } from "./table-view.ts";
import { textChars } from "./text-width.ts";
import { widestNameChars } from "./theme.ts";

const widestChars = 30;
// A name with marks has more room than a name by itself, so a box never leaves too little of it to tell
// it apart, but not on a phone, where the styles hold it to a name's own. A short name still leaves
// room for a box after it.
const widestMarkedNameChars = 34;
const narrowestNameChars = 12;

// A row's slot before its first value: the record's marks, then the first value's dot, which hangs
// back into it.
export const rowSlotChars = 2 + draftMarkChars;

// A header's label is smaller than a cell's text, so each of its characters is 0.9 of one, and has
// room beside it for its sort and filter marks and its menu's arrow.
const headerCharScale = 0.9;
const headerMarksChars = 5;

// Browsers drop part of a pixel from a column's width, and Safari draws text after a hyphen slightly
// wider than it is measured, so a value that just fits would be cut short.
const drawnWiderRoom = "1px";

const cellSides =
  "2 * var(--table-horizontal-spacing, var(--mantine-spacing-sm))";

// The longest a column's cells hold, in characters, drawn first, after the row's slot, or later, with
// their marks. A kind whose own width leaves out their marks has room for them beside it when first,
// so counts the words alone there, and `fitting` is the longest later of those whose words its own
// width fits, so marks never cut them short.
export interface LongestText {
  first: number;
  later: number;
  fitting?: number;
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

// How many characters a value's colours take, each a square before a name.
function colourChars<Rec extends GridRecord>(
  column: Column<Rec>,
  record: Rec,
): number {
  if (column.colour === undefined && column.choiceColour === undefined) {
    return 0;
  }
  const squares =
    colouredChoices(column, column.value(record))?.length ??
    Number(colourOf(column, record) !== null);
  return squares * colouredNameChars;
}

// A warning's box after the value, which its words take the room of in an empty value's place.
const warningChars = <Rec extends GridRecord>(
  column: Column<Rec>,
  record: Rec,
): number => {
  const warning = column.status?.(record);
  return warning === undefined ? 0 : factBoxChars(warning.words);
};

function longestIn<Rec extends GridRecord>(
  column: Column<Rec>,
  records: readonly Rec[],
  measure: (text: string) => number,
  widestWords: number,
): LongestText {
  const kind = kindOf(column);
  const ownWidth = kind.measured ? 0 : kind.width(column, 0);
  const longest = { first: 0, later: 0, fitting: 0 };
  for (const record of records) {
    const words = Math.min(
      measure(shown(column, valueOrStandIn(column, record))),
      widestWords,
    );
    const marked =
      words +
      colourChars(column, record) +
      classMarkChars(column.recordClass?.(record)) +
      (column.trailingChars?.(record) ?? 0) +
      warningChars(column, record);
    const draft =
      cellDraft(markingDraftOf(record, column), markedFor(column, record)) ??
      column.changedElsewhere?.(record);
    const later = marked + (draft === undefined ? 0 : draftMarkChars);
    longest.first = Math.max(
      longest.first,
      kind.measured ? marked + draftBoxChars(record.draft) : words,
    );
    longest.later = Math.max(longest.later, later);
    if (words <= ownWidth) longest.fitting = Math.max(longest.fitting, later);
  }
  return {
    first: Math.ceil(longest.first),
    later: Math.ceil(longest.later),
    ...(kind.measured ? {} : { fitting: Math.ceil(longest.fitting) }),
  };
}

// The longest each column's cells hold, among every record the table holds, so the widths never
// depend on the search or filters a page opens with, measured as drawn. A name counts no more than
// its limit, so its marks alone take it further. A column set in characters needs none.
// Whether a column's width comes from what its cells hold, and they can be read yet.
export const measuredByText = (
  column: Pick<AnyColumn, "cellChars" | "wordsUnread">,
) => column.cellChars === undefined && column.wordsUnread !== true;

export function longestTexts<Rec extends GridRecord>(
  columns: readonly Column<Rec>[],
  records: readonly Rec[],
  nameColumn?: string,
  measure: (text: string) => number = textChars,
): Map<string, LongestText> {
  return new Map(
    columns
      .filter(measuredByText)
      .map((column) => [
        column.key,
        longestIn(
          column,
          records,
          measure,
          column.key === nameColumn ? widestNameChars : Infinity,
        ),
      ]),
  );
}

function nameCellChars(column: AnyColumn, longest: number): number {
  const widest = kindOf(column).measured
    ? widestMarkedNameChars
    : widestNameChars;
  return Math.max(narrowestNameChars, Math.min(longest, widest));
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
  const fits =
    column.cellChars ??
    Math.max(
      kindOf(column).width(column, holds),
      first ? 0 : (longest?.fitting ?? 0),
    );
  const cells =
    name && column.cellChars === undefined
      ? nameCellChars(column, fits)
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

// A column as the table places it. The first holds the row's slot; a live copy stands beside its
// column.
export interface PlacedColumn {
  // Its own, where its live copy shares its key.
  id: string;
  key: string;
  width: ColumnWidth;
  set: number | undefined;
  first: boolean;
  name: boolean;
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
    setWidthOf: (key: string, id: string) => number | undefined;
  },
): PlacedColumn[] {
  return columns.flatMap((column, index) => {
    const place = { first: index === 0, name: column.key === nameColumn };
    const { key } = column;
    const own: PlacedColumn = {
      id: key,
      key,
      width: columnWidth(column, longestText, place),
      set: setWidthOf(key, key),
      ...place,
    };
    const live = liveBeside(column);
    const liveId = `${key}-live`;
    return live === undefined
      ? [own]
      : [
          own,
          {
            id: liveId,
            key,
            width: columnWidth(live, longestText),
            set: setWidthOf(key, liveId),
            first: false,
            name: false,
          },
        ];
  });
}

// Everything a table's widths read from its columns, their live copies, the widths set and whether
// its rows end in a ⋯, so a table works them out again only when one of them changes. A kind whose
// width its values don't set gives it alone, such as a list column's longest choice.
export function widthsKey<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  liveBeside: (column: Column<Rec, Change>) => AnyColumn | undefined,
  setWidths: {
    view: Readonly<Record<string, number>> | undefined;
    kept: readonly KeptWidth[];
  },
  actions: boolean,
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
    actions,
    setWidths,
    columns.map((column) => {
      const live = liveBeside(column);
      return [read(column), live === undefined ? null : read(live)];
    }),
  ]);
}

// The room beside a column's characters: the first's for a row's tick, its slot, and for its marks
// where its characters leave them out.
function roomBeside({ width, first }: PlacedColumn): string[] {
  return [
    ...(first ? ["var(--row-tick-room, 0px)"] : []),
    ...(first && width.countsMarks ? [`${String(rowSlotChars)}ch`] : []),
    ...(first && !width.countsMarks ? ["var(--record-mark-room)"] : []),
  ];
}

// The widest the first column starts, so it stays frozen in a narrow table, such as on a phone: its
// share of the table's scrolling box, less a pixel, since the box's width is measured in whole
// pixels.
const frozenStart = `calc(${String(frozenShare * 100)}cqi - 1px)`;

// The width a column starts at in CSS: to fit its cells' characters and its header's, or, when set,
// in pixels.
function startingWidth(column: PlacedColumn): string {
  const { width, set, name } = column;
  if (set !== undefined) return `${String(set)}px`;
  const cells = `${String(width.cells)}ch`;
  const held =
    name && width.cells > widestNameChars
      ? `min(${cells}, var(--widest-name, ${cells}))`
      : cells;
  const fitting = `calc(${[
    `max(${held}, ${String(width.header)} * ${String(headerCharScale)}ch + ${String(headerMarksChars)}ch)`,
    drawnWiderRoom,
    cellSides,
    ...roomBeside(column),
  ].join(" + ")})`;
  return column.first ? `min(${fitting}, ${frozenStart})` : fitting;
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
  actions: boolean,
): {
  table: CSSProperties;
  columns: { id: string; key: string | undefined; style: CSSProperties }[];
} {
  const taker = spareTaker(columns);
  const sized = [
    ...columns.map((column) => ({
      id: column.id,
      key: column.key,
      width: startingWidth(column),
    })),
    actions
      ? { id: "actions", key: undefined, width: actionsWidth }
      : { id: "filler", key: undefined, width: "0px" },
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
