// SPDX-License-Identifier: Apache-2.0

// A calculated column's cells, worked out from the row's other columns and read only. A Calculated
// date shows its day, or, while its start has no day, the length it adds after the start's name in
// grey italics. A Calculated duration holds its span in calendar days, shown in the unit chosen, and
// warns where its end is before its start.

import {
  type Calculation,
  calculatedDay,
  calculatedSpan,
  columnsUsed,
  type DaySource,
  daysBetween,
  type DurationUnit,
  type Field,
  type RowInputs,
  workingDaysBetween,
} from "@fathom/shared";
import type { CellChange, CellSource } from "./cell-kinds.tsx";
import { formatDay } from "./day-formats.ts";
import { amountText } from "./duration-cells.ts";
import type { CellRecord, Column } from "./record-table.ts";
import { FilledIn } from "./status-mark.tsx";
import { theWorkingDays, today } from "./today.ts";

const inputsOf = (source: CellSource): RowInputs => {
  const days = new Map(Object.entries(source.days ?? {}));
  const lengths = new Map(Object.entries(source.durations ?? {}));
  return {
    day: (column) => days.get(column),
    length: (column) => lengths.get(column),
  };
};

// A record's values as they are live: those its draft changes from the draft, and the rest as the
// record holds them, or the draft's alone without the record.
function liveSource(
  draft: { changed: readonly string[]; live: CellSource },
  record: CellSource | undefined,
): CellSource {
  if (record === undefined) return draft.live;
  const unchanged = <Value,>(held: Readonly<Record<string, Value>> = {}) =>
    Object.entries(held).filter(([column]) => !draft.changed.includes(column));
  return {
    ...record,
    days: Object.fromEntries([
      ...unchanged(record.days),
      ...Object.entries(draft.live.days ?? {}),
    ]),
    durations: Object.fromEntries([
      ...unchanged(record.durations),
      ...Object.entries(draft.live.durations ?? {}),
    ]),
  };
}

// What a start or end is called: its column's name, its day, or Today.
const sourceName = (source: DaySource, fields: readonly Field[]): string => {
  if ("column" in source) {
    return fields.find(({ id }) => id === source.column)?.name ?? "";
  }
  return "day" in source ? formatDay(source.day) : "Today";
};

// How a Calculated duration's cells show its span in a unit other than calendar days, where its
// size isn't fixed: working days, counted on the calendar.
export type SpanShown<Rec> = (
  record: Rec,
  unit: DurationUnit,
  places: number,
) => string | undefined;

// A column of a calculated type, its cells worked out from those of the columns it uses, whose
// drafts mark it too, and never changed.
export function calculatedColumn<
  Rec extends CellRecord,
  Change extends CellChange,
>(
  column: Column<Rec, Change>,
  calculation: Calculation,
  fields: readonly Field[],
): Column<Rec, Change> & { spanShown?: SpanShown<Rec> } {
  const calculated = {
    ...column,
    readOnly: true,
    changesWith: columnsUsed(calculation),
  };
  if ("add" in calculation) {
    const worked = (source: CellSource) =>
      calculatedDay(calculation, inputsOf(source), today(), theWorkingDays());
    const dayOf = (source: CellSource) => {
      const day = worked(source);
      return day !== undefined && "day" in day ? day.day : "";
    };
    const shown = (record: Rec) => {
      const day = worked(record);
      if (day === undefined) return "";
      if ("day" in day) return formatDay(day.day);
      const from = fields.find(({ id }) => id === day.from)?.name;
      if (from === undefined) return "";
      const { amount, unit } = day.offset;
      const sign = amount < 0 ? "−" : "+";
      return (
        <FilledIn>{`${from} ${sign} ${String(Math.abs(amount))} ${unit}`}</FilledIn>
      );
    };
    return {
      ...calculated,
      value: dayOf,
      live: (draft, record) => dayOf(liveSource(draft, record)),
      content: shown,
      liveContent: shown,
    };
  }
  const { start, end } = calculation;
  const span = (source: CellSource) =>
    calculatedSpan(calculation, inputsOf(source), today());
  const daysOf = (source: CellSource) => {
    const days = span(source);
    return typeof days === "object"
      ? `${String(daysBetween(days.start, days.end) + 1)} d`
      : "";
  };
  return {
    ...calculated,
    value: daysOf,
    live: (draft, record) => daysOf(liveSource(draft, record)),
    status: (record) =>
      span(record) === "reversed"
        ? {
            words: `${sourceName(end, fields)} is before ${sourceName(start, fields)}`,
          }
        : undefined,
    spanShown: (record, unit, places) => {
      const days = span(record);
      return unit === "wd" && typeof days === "object"
        ? amountText(
            workingDaysBetween(days.start, days.end, theWorkingDays()),
            "wd",
            places,
          )
        : undefined;
    },
  };
}
