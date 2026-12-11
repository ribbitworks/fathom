// SPDX-License-Identifier: Apache-2.0

// A calculated column's cells, read only, worked out from the row's other columns: a Calculated
// date's day and a Calculated duration's span.

import {
  builtInColumnNames,
  builtInDays,
  type Calculation,
  calculatedDay,
  calculatedSpan,
  columnsUsed,
  type DaySource,
  daysBetween,
  type DurationUnit,
  type Field,
  isBuiltInDay,
  type RowInputs,
  type Weekday,
  workingDaysBetween,
} from "@fathom/shared";
import type { CellChange, CellSource } from "./cell-kinds.tsx";
import { formatDay } from "./day-formats.ts";
import { amountText } from "./duration-cells.ts";
import type { CellRecord, Column } from "./record-table.ts";
import { FilledIn } from "./status-mark.tsx";
import { theWorkingDays, today } from "./today.ts";

// A row's days and lengths: its Date and Duration columns', and on People its own Start and End,
// held by their keys.
const inputsOf = (source: CellSource): RowInputs => {
  const days = new Map(Object.entries(source.days ?? {}));
  const lengths = new Map(Object.entries(source.durations ?? {}));
  const ownDay = (key: string) => {
    // eslint-disable-next-line security/detect-object-injection -- one of the fixed dates
    const day = source[key];
    return typeof day === "string" ? day : undefined;
  };
  return {
    day: (column) => (isBuiltInDay(column) ? ownDay(column) : days.get(column)),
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
    // People's own dates the draft changes, as they are live.
    ...Object.fromEntries(
      builtInDays
        .filter((key) => draft.changed.includes(key))
        // eslint-disable-next-line security/detect-object-injection -- one of the fixed dates
        .map((key) => [key, draft.live[key]]),
    ),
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

// A column's name, People's own dates' as their columns are named, or none for one not sent.
const columnName = (column: string, fields: readonly Field[]) =>
  isBuiltInDay(column)
    ? builtInColumnNames.get(column)
    : fields.find(({ id }) => id === column)?.name;

// What a start or end is called: its column's name, its day, or Today.
const sourceName = (source: DaySource, fields: readonly Field[]): string => {
  if ("column" in source) return columnName(source.column, fields) ?? "";
  return "day" in source ? formatDay(source.day) : "Today";
};

// How a Calculated duration's cells show its span in a unit other than calendar days, where its
// size isn't fixed: working days, counted on the calendar.
export type SpanShown<Rec> = (
  record: Rec,
  unit: DurationUnit,
  places: number,
) => string | undefined;

// Each record's worked-out value, kept while it, today and the working days are the same, since a
// table asks for every cell's value, words and mark each time it draws.
function keptFor<Value>(
  work: (source: CellSource) => Value,
): (source: CellSource) => Value {
  const kept = new WeakMap<
    CellSource,
    { day: string; days: readonly Weekday[]; value: Value }
  >();
  return (source) => {
    const day = today();
    const days = theWorkingDays();
    const found = kept.get(source);
    if (found?.day === day && found.days === days) return found.value;
    const value = work(source);
    kept.set(source, { day, days, value });
    return value;
  };
}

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
  // A team size's or end date's cells are worked out once the planning settings reach them.
  if ("effort" in calculation) return { ...calculated, value: () => "" };
  if ("add" in calculation) {
    const worked = keptFor((source) =>
      calculatedDay(calculation, inputsOf(source), today(), theWorkingDays()),
    );
    const dayOf = (source: CellSource) => {
      const day = worked(source);
      return day !== undefined && "day" in day ? day.day : "";
    };
    const shown = (record: Rec) => {
      const day = worked(record);
      if (day === undefined) return "";
      if ("day" in day) return formatDay(day.day);
      const from = columnName(day.from, fields);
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
  const span = keptFor((source) =>
    calculatedSpan(calculation, inputsOf(source), today()),
  );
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
