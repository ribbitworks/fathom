// SPDX-License-Identifier: Apache-2.0

// A Duration column's lengths, such as 2 wk: a whole amount in one unit, what one reads as typed,
// a day moved by one, and the length between two days, both counting the start day as the first.

import { z } from "zod";
import { addDays, addMonths, daysBetween, daysInWeek } from "./cycles.ts";
import { monthsInYear } from "./days.ts";
import {
  isWorkingDay,
  type Weekday,
  workingDaysBetween,
} from "./working-week.ts";

export const durationUnits = ["d", "wd", "wk", "mo"] as const;

export const durationUnitSchema = z.enum(durationUnits);

export type DurationUnit = z.infer<typeof durationUnitSchema>;

// The longest length typed, in any unit, well past any plan, and within what the database keeps.
export const durationLimit = 9999;

export const durationSchema = z.object({
  amount: z.number().int().min(-durationLimit).max(durationLimit),
  unit: durationUnitSchema,
});

export type Duration = z.infer<typeof durationSchema>;

const daysInYear = 365.25;

// The working days in a week, by which a working day's size is set.
const workingDaysInWeek = 5;

// Each unit's size in calendar days, for showing one unit in another, comparing and adding up, the
// same for every record: a working day is 7/5 of a day.
export function unitDays(unit: DurationUnit): number {
  switch (unit) {
    case "d":
      return 1;
    case "wd":
      return daysInWeek / workingDaysInWeek;
    case "wk":
      return daysInWeek;
    case "mo":
      return daysInYear / monthsInYear;
  }
}

export const durationIn = (
  { amount, unit }: Duration,
  shown: DurationUnit,
): number =>
  unit === shown ? amount : (amount * unitDays(unit)) / unitDays(shown);

// A month's size in days, 30.4375, needs four decimal places.
const daysPrecision = 1e4;

// A length's size in calendar days, to the places a month's size needs, so a working day's size,
// which floating point can't hold exactly, comes out the same every time.
export const durationDays = ({ amount, unit }: Duration): number =>
  Math.round(amount * unitDays(unit) * daysPrecision) / daysPrecision;

// A length as typed, by its unit's code, with a minus sign where it counts back, such as −1 wk.
export const durationText = ({ amount, unit }: Duration): string =>
  `${amount < 0 ? "−" : ""}${String(Math.abs(amount))} ${unit}`;

// The day months away, as the calendar's months run, the last day of a shorter month where the start's
// day doesn't exist in it; counting the start as the first, the span ends the day before it, or on
// it when cut short to the month's end, and back from the start, the day after it.
function plusMonths(start: string, months: number): string {
  const reached = addMonths(start, months);
  if (months < 0) return addDays(reached, 1);
  const cutShort = dayOfMonth(reached) < dayOfMonth(start);
  return cutShort ? reached : addDays(reached, -1);
}

const dayOfMonth = (day: string): number => Number(day.slice(-2));

// The start begins on a working day, the next one, or the one before counting back; each working day
// after it counts until the amount is reached.
function plusWorkingDays(
  start: string,
  amount: number,
  workingDays: readonly Weekday[],
): string {
  const step = Math.sign(amount);
  let day = start;
  while (!isWorkingDay(day, workingDays)) day = addDays(day, step);
  for (let counted = 1; counted < Math.abs(amount);) {
    day = addDays(day, step);
    if (isWorkingDay(day, workingDays)) counted += 1;
  }
  return day;
}

// The last day of the span of the length given from the start, the start counting as its first.
export function plusDuration(
  start: string,
  { amount, unit }: Duration,
  workingDays: readonly Weekday[],
): string {
  if (amount === 0) return start;
  switch (unit) {
    case "d":
    case "wk": {
      const days = unit === "wk" ? amount * daysInWeek : amount;
      return addDays(start, days - Math.sign(amount));
    }
    case "wd":
      return plusWorkingDays(start, amount, workingDays);
    case "mo":
      return plusMonths(start, amount);
  }
}

// The length from the start to the end, both counted, in the unit given; an end before the start is
// reversed rather than a length.
export function spanBetween(
  start: string,
  end: string,
  unit: DurationUnit,
  workingDays: readonly Weekday[],
): number | "reversed" {
  if (end < start) return "reversed";
  if (unit === "wd") return workingDaysBetween(start, end, workingDays);
  return (daysBetween(start, end) + 1) / unitDays(unit);
}

// What a typed unit is called, by its code, its short names and its whole names.
const unitNames = new Map<string, DurationUnit>([
  ["d", "d"],
  ["day", "d"],
  ["days", "d"],
  ["calendar day", "d"],
  ["calendar days", "d"],
  ["wd", "wd"],
  ["working day", "wd"],
  ["working days", "wd"],
  ["w", "wk"],
  ["wk", "wk"],
  ["week", "wk"],
  ["weeks", "wk"],
  ["m", "mo"],
  ["mo", "mo"],
  ["month", "mo"],
  ["months", "mo"],
]);

// Why a typed length is refused: no amount, as a date or words alone, two units, part of a unit,
// more than the longest, or a unit not known.
export type DurationRefusal =
  "amount" | "oneUnit" | "whole" | "tooLong" | "unit";

// Why a length typed in a column is refused, naming the column.
export function durationRefusalWords(
  refusal: DurationRefusal,
  label: string,
): string {
  switch (refusal) {
    case "amount":
      return `Type an amount for ${label}, such as 2 wk.`;
    case "oneUnit":
      return `Type one unit for ${label}, such as 3 mo.`;
    case "whole":
      return `Type a whole number for ${label}, such as 2 wk.`;
    case "tooLong":
      return `Use −9,999 to 9,999 for ${label}.`;
    case "unit":
      return `Type d, wd, wk or mo for ${label}, such as 2 wk.`;
  }
}

// A day typed in any form: digits joined by a dash or a slash, or a month's name and then a day.
const looksLikeDay = [/\d[-/]\d/u, /^[a-z]{3,9}\.? \d/u];

// A sign, a number, whole or not, and words naming a unit, if any.
const typedLength = /^([−-]?)\s*([\d.,]+)([a-z ]*)$/u;

// What a Duration cell holds once typed, or why it's refused. A bare number takes the column's
// unit, and a minus sign counts back.
export function parseDuration(
  text: string,
  columnUnit: DurationUnit,
): { empty: true } | { duration: Duration } | { refused: DurationRefusal } {
  const typed = text.trim().toLowerCase();
  if (typed === "") return { empty: true };
  if (!/\d/u.test(typed) || looksLikeDay.some((form) => form.test(typed))) {
    return { refused: "amount" };
  }
  const parts = typedLength.exec(typed);
  if (parts === null) {
    return { refused: /\d\D+\d/u.test(typed) ? "oneUnit" : "unit" };
  }
  const [, minus = "", number = "", words = ""] = parts;
  if (/[.,]/u.test(number)) return { refused: "whole" };
  if (Number(number) > durationLimit) return { refused: "tooLong" };
  const named = words.trim();
  const unit = named === "" ? columnUnit : unitNames.get(named);
  if (unit === undefined) return { refused: "unit" };
  return {
    duration: { amount: (minus === "" ? 1 : -1) * Number(number), unit },
  };
}
