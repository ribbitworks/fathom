// SPDX-License-Identifier: Apache-2.0

// Calculated columns, worked out rather than typed: a Calculated date is a start plus a length,
// and a Calculated duration the span from a start to an end.

import { z } from "zod";
import { builtInColumnNames } from "./changes.ts";
import { classifiedFieldNames, type DataClasses } from "./data-classes.ts";
import { daySchema } from "./days.ts";
import {
  type Duration,
  durationSchema,
  durationText,
  plusDuration,
} from "./durations.ts";
import type { Weekday } from "./working-week.ts";

// People's own dates a calculation may use, by their keys, as its Date columns are by theirs.
export const builtInDays = ["startDate", "endDate"] as const;

export type BuiltInDay = (typeof builtInDays)[number];

export const isBuiltInDay = (column: string): column is BuiltInDay =>
  (builtInDays as readonly string[]).includes(column);

// One of People's own dates as a calculation shows and classes it: its column's name, such as
// Start, the detail's, such as Start date, and the detail's class.
export const builtInDayOf = (key: BuiltInDay, dataClasses: DataClasses) => ({
  key,
  name: String(builtInColumnNames.get(key)),
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed dates
  detail: classifiedFieldNames[key],
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed dates
  tier: dataClasses[key],
});

const columnSource = z.strictObject({
  column: z.union([z.uuid(), z.enum(builtInDays)]),
});

// The day a calculation starts or ends on: a Date column's on each row, a fixed day, or today.
export const daySourceSchema = z.union([
  columnSource,
  z.strictObject({ day: daySchema }),
  z.strictObject({ today: z.literal(true) }),
]);

export type DaySource = z.infer<typeof daySourceSchema>;

// The length a Calculated date adds: a Duration column's on each row, or a fixed length.
export const lengthSourceSchema = z.union([
  columnSource,
  z.strictObject({ length: durationSchema }),
]);

export type LengthSource = z.infer<typeof lengthSourceSchema>;

const dateCalculationSchema = z.strictObject({
  start: daySourceSchema,
  add: lengthSourceSchema,
});

const spanCalculationSchema = z.strictObject({
  start: daySourceSchema,
  end: daySourceSchema,
});

export const calculationSchema = z.union([
  dateCalculationSchema,
  spanCalculationSchema,
]);

export type Calculation = z.infer<typeof calculationSchema>;

export const calculatedTypes = [
  "calculated_date",
  "calculated_duration",
] as const;

export const isCalculatedType = (type: string): boolean =>
  (calculatedTypes as readonly string[]).includes(type);

const isColumn = (source: DaySource | LengthSource) => "column" in source;
const isToday = (source: DaySource) => "today" in source;

// Why a column of the type can't take the calculation, or undefined where it can. A pair with no
// column gives the same value on every row, so it's refused, but for today, which changes daily,
// with a fixed side.
export function calculationProblem(
  type: string,
  calculation: Calculation,
): string | undefined {
  const { start } = calculation;
  if (type === "calculated_date") {
    if (!("add" in calculation)) return "Choose what to add";
    const { add } = calculation;
    return isColumn(start) || isColumn(add) || isToday(start)
      ? undefined
      : "Start or Add needs to be a column";
  }
  if (!("end" in calculation)) return "Choose an end";
  const { end } = calculation;
  const withColumn = isColumn(start) || isColumn(end);
  return withColumn || isToday(start) !== isToday(end)
    ? undefined
    : "Start or End needs to be a column";
}

// The columns a calculation uses, start first, People's own dates among them by their keys.
export const columnsUsed = (calculation: Calculation): string[] =>
  Object.values(calculation).flatMap((source: DaySource | LengthSource) =>
    "column" in source ? [source.column] : [],
  );

// A row's days and lengths in the columns a calculation may use.
export interface RowInputs {
  day: (column: string) => string | undefined;
  length: (column: string) => Duration | undefined;
}

const dayOf = (source: DaySource, row: RowInputs, today: string) =>
  "column" in source
    ? row.day(source.column)
    : "day" in source
      ? source.day
      : today;

// A Calculated date's day on a row; while its start has no day, the length to add and the start's
// column; or nothing, without a length.
export function calculatedDay(
  calculation: Calculation,
  row: RowInputs,
  today: string,
  workingDays: readonly Weekday[],
): { day: string } | { offset: Duration; from: string } | undefined {
  if (!("add" in calculation)) return undefined;
  const { start, add } = calculation;
  const length = "column" in add ? row.length(add.column) : add.length;
  if (length === undefined) return undefined;
  if ("column" in start) {
    const day = row.day(start.column);
    return day === undefined
      ? { offset: length, from: start.column }
      : { day: plusDuration(day, length, workingDays) };
  }
  const day = "day" in start ? start.day : today;
  return { day: plusDuration(day, length, workingDays) };
}

// A Calculated duration's start and end days on a row, reversed where the end is before the start,
// or nothing while either has no day.
export function calculatedSpan(
  calculation: Calculation,
  row: RowInputs,
  today: string,
): { start: string; end: string } | "reversed" | undefined {
  if (!("end" in calculation)) return undefined;
  const start = dayOf(calculation.start, row, today);
  const end = dayOf(calculation.end, row, today);
  if (start === undefined || end === undefined) return undefined;
  return end < start ? "reversed" : { start, end };
}

// A calculation in words, such as "Contract award + Kick-off after" or "Today to 2027-12-31", its
// columns by name, People's own dates as their columns are, or "A column" for one the reader can't
// name.
export function calculationInWords(
  calculation: Calculation,
  name: (id: string) => string | undefined,
): string {
  const columnWords = (column: string) =>
    (isBuiltInDay(column) ? builtInColumnNames.get(column) : name(column)) ??
    "A column";
  const dayWords = (source: DaySource) =>
    "column" in source
      ? columnWords(source.column)
      : "day" in source
        ? source.day
        : "Today";
  if ("end" in calculation) {
    return `${dayWords(calculation.start)} to ${dayWords(calculation.end)}`;
  }
  const { add } = calculation;
  const added =
    "column" in add ? columnWords(add.column) : durationText(add.length);
  return `${dayWords(calculation.start)} + ${added}`;
}
