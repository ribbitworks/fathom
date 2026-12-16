// SPDX-License-Identifier: Apache-2.0

// Where a value Fathom fills in comes from, in one form for a table's cells and a record's details.

import { roundedUpTo } from "@fathom/shared";
import { VisuallyHidden } from "@mantine/core";
import { cellKinds } from "./cell-kinds.tsx";
import { inViewUnits } from "./grid-columns.tsx";
import type { Column, GridRecord } from "./record-table.ts";
import { FilledIn } from "./status-mark.tsx";
import { tipAttribute, Tipped } from "./table-tips.tsx";
import {
  type ColumnUnit,
  standInOf,
  unitAmountWords,
  type View,
} from "./table-view.ts";

// A value with a unit in words, the unit spelled out, as a panel has room to, such as 1 person-week,
// one or several as the amount is shown, rounded up to the column's places, if any.
export function spelledOut(
  column: Column<never>,
  unit: ColumnUnit,
  value: string,
): string {
  const shown = cellKinds[column.kind].inWords(
    { ...column, unit: undefined },
    value,
  );
  const amount =
    column.places === undefined
      ? Number(value)
      : roundedUpTo(Number(value), column.places);
  return unitAmountWords(shown, amount, unit);
}

// What a column's stand-in comes from, with an amount's unit spelled out, such as Features: 222.5
// person-days, and a tip naming its parts, if it has any, in one form wherever it is said, so the
// table and the details never word it apart.
export interface StandInSource {
  words: string;
  tip?: string | undefined;
}
export function standInSource(
  column: Column<never>,
  record: object,
  // The stand-in, where the caller has already worked it out.
  standIn = standInOf(column, record as never),
): StandInSource | undefined {
  const { standInFrom: from, unit } = column;
  if (from === undefined || standIn === undefined) return undefined;
  return {
    words: `${from.label}: ${unit === undefined ? standIn : spelledOut(column, unit, standIn)}`,
    tip: from.tip?.(record as never),
  };
}

// A stand-in's source in words, its parts in its tip.
export const StandInWords = ({ source }: { source: StandInSource }) =>
  source.tip === undefined ? (
    source.words
  ) : (
    <Tipped tip={source.tip}>{source.words}</Tipped>
  );

// A column's stand-in source in the unit the table shows.
export function standInInView(
  column: Column<never>,
  view: Pick<View, "units" | "places">,
  record: object,
): StandInSource | undefined {
  return standInSource(inViewUnits(column, view), record);
}

// An empty cell's stand-in, with a tip, also read aloud, of where it comes from.
export function StandInCell({
  shown,
  source,
}: {
  shown: string;
  source: StandInSource;
}) {
  const said =
    source.tip === undefined ? [source.words] : [source.words, source.tip];
  return (
    <span {...{ [tipAttribute]: said.join("\n") }}>
      <span aria-hidden>{shown}</span>
      <VisuallyHidden>{said.join(", ")}</VisuallyHidden>
    </span>
  );
}

export function FilledInCell<Rec extends GridRecord, Change>({
  column,
  record,
  standIn,
}: {
  column: Column<Rec, Change>;
  record: Rec | undefined;
  standIn: string;
}) {
  const content = record && column.standInContent?.(record);
  const source =
    record === undefined || content !== undefined
      ? undefined
      : standInSource(column, record, standIn);
  return (
    <FilledIn>
      {source === undefined ? (
        (content ?? standIn)
      ) : (
        <StandInCell shown={standIn} source={source} />
      )}
    </FilledIn>
  );
}
