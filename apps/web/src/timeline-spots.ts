// SPDX-License-Identifier: Apache-2.0

// Where a column's values fall on its table's timeline: a day, or the days of a cycle, asked of every
// column the same way, so the timeline knows nothing of what its records are.

import { isMonth, lastDayOfMonth } from "@fathom/shared";
import { formatDay, formatMonth } from "./day-formats.ts";
import { asText, type TableColumn } from "./table-view.ts";

// One value's place on the timeline, and its words for the mark's tip.
export interface ColumnSpot {
  first: string;
  last: string;
  words: string;
  // For a run of days drawn as a band: what it is, so only columns holding the same one share it.
  band?: string;
  // Whether the words name something before giving its days, which a colon then sets off.
  named?: true;
}

type SpottedColumn<Row> = Pick<TableColumn<Row>, "kind" | "value" | "spots">;

// Whether a column's values are marks on a timeline: its own spots, a date, or a month.
export const marksTimeline = ({
  kind,
  spots,
}: Pick<TableColumn<never>, "kind" | "spots">): boolean =>
  spots !== undefined || kind === "date" || kind === "month";

const daySpot = (day: string, words: string): ColumnSpot => ({
  first: day,
  last: day,
  words,
});

// Where a row's value in a column falls, nowhere for an empty one. A month falls on its last day, as
// "needed by March" means by the end of March.
export function spotsOf<Row>(
  column: SpottedColumn<Row>,
  row: Row,
): readonly ColumnSpot[] {
  if (column.spots !== undefined) return column.spots(row);
  if (!marksTimeline(column)) return [];
  const value = asText(column.value(row) ?? "");
  if (column.kind === "date") {
    return value === "" ? [] : [daySpot(value, formatDay(value))];
  }
  return isMonth(value)
    ? [daySpot(lastDayOfMonth(`${value}-01`), formatMonth(value))]
    : [];
}

// Whether two lists of spots fall in the same places, whatever their words.
export const sameSpots = (
  some: readonly ColumnSpot[],
  others: readonly ColumnSpot[],
): boolean =>
  some.length === others.length &&
  some.every(({ first, last, band }, at) => {
    const other = others.at(at);
    return other?.first === first && other.last === last && other.band === band;
  });
