// SPDX-License-Identifier: Apache-2.0

// Calculated columns, worked out rather than typed: a Calculated date is a start plus a length,
// a Calculated duration the span from a start to an end, a Calculated team size the people an
// effort needs from a start to an end, and a Calculated end date the day a team ends an effort.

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
import { planColumnNames } from "./plan-column-names.ts";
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

// A plan's own cycles and months a team size or end date may start or end on, by their keys.
export const planSpanColumns = [
  "startCycle",
  "targetCycle",
  "startMonth",
  "neededBy",
] as const;

const columnSource = z.strictObject({
  column: z.union([z.uuid(), z.enum(builtInDays), z.enum(planSpanColumns)]),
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

// The effort a team size or end date works from: an Effort column's, or a plan's own Effort.
const effortSourceSchema = z.strictObject({
  column: z.union([z.uuid(), z.literal("estimateHours")]),
});

const teamSizeCalculationSchema = z.strictObject({
  start: daySourceSchema,
  end: daySourceSchema,
  effort: effortSourceSchema,
});

// The team an end date works from: a Number or Calculated team size column's, or a fixed number.
const teamSourceSchema = z.union([
  z.strictObject({ column: z.uuid() }),
  z.strictObject({ people: z.number().positive() }),
]);

const endDateCalculationSchema = z.strictObject({
  start: daySourceSchema,
  effort: effortSourceSchema,
  team: teamSourceSchema,
});

export const calculationSchema = z.union([
  dateCalculationSchema,
  spanCalculationSchema,
  teamSizeCalculationSchema,
  endDateCalculationSchema,
]);

export type Calculation = z.infer<typeof calculationSchema>;

// Any input of any calculation: a start, an end, an add, an effort or a team.
type CalculationSource = Calculation extends infer Shape
  ? Shape extends unknown
    ? Shape[keyof Shape]
    : never
  : never;

// A Calculated team size's or end date's calculation, which works from an effort.
export type TeamCalculation = Extract<Calculation, { effort: unknown }>;

export const calculatedTypes = [
  "calculated_date",
  "calculated_duration",
  "calculated_team_size",
  "calculated_end_date",
] as const;

export type CalculatedType = (typeof calculatedTypes)[number];

export const isCalculatedType = (type: string): type is CalculatedType =>
  (calculatedTypes as readonly string[]).includes(type);

// The calculated types that work from an effort and the planning settings.
export const isTeamCalculatedType = (type: string): boolean =>
  type === "calculated_team_size" || type === "calculated_end_date";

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
  // A team size or end date always works from an Effort column.
  if (type === "calculated_team_size") {
    if (!("end" in calculation)) return "Choose an end";
    return "effort" in calculation ? undefined : "Choose an Effort column";
  }
  if (type === "calculated_end_date") {
    return "team" in calculation ? undefined : "Choose a team size";
  }
  if (type === "calculated_date") {
    if (!("add" in calculation)) return "Choose what to add";
    const { add } = calculation;
    return isColumn(start) || isColumn(add) || isToday(start)
      ? undefined
      : "Start or Add needs to be a column";
  }
  if (!("end" in calculation) || "effort" in calculation) {
    return "Choose an end";
  }
  const { end } = calculation;
  const withColumn = isColumn(start) || isColumn(end);
  return withColumn || isToday(start) !== isToday(end)
    ? undefined
    : "Start or End needs to be a column";
}

// The columns a calculation uses, start first, People's own dates and a plan's own columns among
// them by their keys.
export const columnsUsed = (calculation: Calculation): string[] =>
  Object.values(calculation).flatMap((source: CalculationSource) =>
    "column" in source ? [source.column] : [],
  );

// The columns a column follows, by its settings: those a calculation works out from, or the Record
// column a lookup follows and the column it shows, once both are set.
export const columnsFollowedBy = ({
  calculation,
  lookupVia,
  lookupShows,
}: {
  calculation?: Calculation | null | undefined;
  lookupVia?: string | null | undefined;
  lookupShows?: string | null | undefined;
}): string[] => {
  if (calculation != null) return columnsUsed(calculation);
  return lookupVia == null || lookupShows == null
    ? []
    : [lookupVia, lookupShows];
};

// How a column that follows another says so: a lookup follows its columns, and a calculated column
// works out from its inputs.
export const followsLine = (
  follower: { name?: unknown; type?: unknown },
  name: unknown,
): string =>
  `${String(follower.name)} ${follower.type === "lookup" ? "follows" : "works out from"} ${String(name)}`;

// The first of the columns given by the table's order, those it doesn't name after it in the order
// given, so a column's followers are named the same wherever they are.
export function leftMostOf<Column extends { id: string }>(
  columns: readonly Column[],
  order: readonly string[],
): Column | undefined {
  const placeOf = ({ id }: Column) => {
    const place = order.indexOf(id);
    return place === -1 ? order.length : place;
  };
  return columns.toSorted((one, other) => placeOf(one) - placeOf(other))[0];
}

// The columns given, and those each follows in turn, each once, however they loop.
export function columnsReached(
  columns: readonly string[],
  followed: (column: string) => readonly string[],
): string[] {
  const seen = new Set<string>();
  const waiting = [...columns];
  for (
    let column = waiting.pop();
    column !== undefined;
    column = waiting.pop()
  ) {
    if (seen.has(column)) continue;
    seen.add(column);
    waiting.push(...followed(column));
  }
  return [...seen];
}

// Whether following the columns given, and those each follows in turn, reaches the target column,
// as a column working from itself would.
export const leadsTo = (
  columns: readonly string[],
  followed: (column: string) => readonly string[],
  target: string,
): boolean => columnsReached(columns, followed).includes(target);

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
  if (!("end" in calculation) || "effort" in calculation) return undefined;
  const start = dayOf(calculation.start, row, today);
  const end = dayOf(calculation.end, row, today);
  if (start === undefined || end === undefined) return undefined;
  return end < start ? "reversed" : { start, end };
}

// A plan's own columns a team size or end date may work from, by their names.
const planNames: ReadonlyMap<string, string> = new Map(
  [...planSpanColumns, "estimateHours" as const].map((key) => [
    key,
    // eslint-disable-next-line security/detect-object-injection -- one of a plan's own columns
    planColumnNames[key],
  ]),
);

// A calculation in words, such as "Contract award + Kick-off after" or "Today to 2027-12-31", its
// columns by name, People's own dates as their columns are, or "A column" for one the reader can't
// name.
export function calculationInWords(
  calculation: Calculation,
  name: (id: string) => string | undefined,
): string {
  const columnWords = (column: string) =>
    (isBuiltInDay(column)
      ? builtInColumnNames.get(column)
      : (planNames.get(column) ?? name(column))) ?? "A column";
  const dayWords = (source: DaySource) =>
    "column" in source
      ? columnWords(source.column)
      : "day" in source
        ? source.day
        : "Today";
  if ("effort" in calculation) {
    const effort = columnWords(calculation.effort.column);
    if ("end" in calculation) {
      return `${dayWords(calculation.start)} to ${dayWords(calculation.end)} for ${effort}`;
    }
    const { team } = calculation;
    const by =
      "column" in team
        ? columnWords(team.column)
        : `${String(team.people)} people`;
    return `${dayWords(calculation.start)} + ${effort} by ${by}`;
  }
  if ("end" in calculation) {
    return `${dayWords(calculation.start)} to ${dayWords(calculation.end)}`;
  }
  const { add } = calculation;
  const added =
    "column" in add ? columnWords(add.column) : durationText(add.length);
  return `${dayWords(calculation.start)} + ${added}`;
}
