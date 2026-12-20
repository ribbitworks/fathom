// SPDX-License-Identifier: Apache-2.0

// Days, moments and months as people read them, in their own language, each with its year.

import {
  parseDay,
  type ValueKind,
  type ValueWording,
  valueInWords,
} from "@fathom/shared";

const day = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// A date as people read it, with its year.
export function formatDay(value: string): string {
  return day.format(parseDay(value));
}

// A day in words, kept on one line where the words around it wrap.
export const wholeDay = (words: string): string =>
  words.replaceAll(" ", "\u00a0");

const dayInYear = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

// Two days as people read them, such as Jan 1 to Mar 31, 2027, naming the year once when both
// share it. Intl's own range uses a dash, which Fathom's words don't.
export function formatDayRange(first: string, last: string): string {
  if (first.slice(0, 4) !== last.slice(0, 4)) {
    return `${formatDay(first)} to ${formatDay(last)}`;
  }
  return `${dayInYear.format(parseDay(first))} to ${formatDay(last)}`;
}

const momentDay = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

const momentTime = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

// A day and a time joined in Fathom's own words, as browsers join them differently, some with "at".
export const dayWithTime = (dayWords: string, timeWords: string): string =>
  `${dayWords}, ${timeWords}`;

// A moment, such as when something was saved, as people read it where they are, with its year and
// time.
export function formatMoment(value: string): string {
  const date = new Date(value);
  return dayWithTime(momentDay.format(date), momentTime.format(date));
}

// The day a moment falls on where the reader is, as YYYY-MM-DD.
export const localDayOf = (moment: string): string =>
  localDay.format(new Date(moment));

const localDay = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// The day of a moment, such as when something was saved, as people read it where they are, with its
// year.
export function formatMomentDay(moment: string): string {
  return momentDay.format(new Date(moment));
}

const month = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Kept, since a grid of months names each one for every row.
const monthsFormatted = new Map<string, string>();

// A month, such as 2027-03, as people read it, such as Mar 2027.
export function formatMonth(value: string): string {
  const known = monthsFormatted.get(value);
  if (known !== undefined) return known;
  const formatted = month.format(parseDay(`${value}-01`));
  monthsFormatted.set(value, formatted);
  return formatted;
}

interface Expected {
  expected: string;
  undated?: true | undefined;
}

// When a planned hire is expected: its month, or no target date when that month comes from none,
// since it would move with the day shown.
export const expectedWords = ({ expected, undated }: Expected): string =>
  undated === true ? "no target date" : `expected ${formatMonth(expected)}`;

// Why a planned hire has no work before the month it is expected, wherever Capacity says so.
export const joinsFromWords = (expected: string): string =>
  `Can't join before ${formatMonth(expected)}`;

// What marks a planned hire, with when it is expected.
export const plannedWords = (planned: Expected): string =>
  `Planned, ${expectedWords(planned)}`;

// Two months as people read them, such as Jan 2027 to Mar 2027, or the one month when both are it.
export function formatMonthRange(first: string, last: string): string {
  return first === last
    ? formatMonth(first)
    : `${formatMonth(first)} to ${formatMonth(last)}`;
}

const browserWording: ValueWording = { day: formatDay, month: formatMonth };

// A stored value of a kind in the reader's words, a cycle by the name given where one is, or none
// for a value that isn't of its kind.
export const wordsOf =
  (kind: ValueKind, cycle?: ValueWording["cycle"]) =>
  (value: string): string | undefined =>
    valueInWords(kind, value, { ...browserWording, cycle });

const dayWords = wordsOf("day");
const monthWords = wordsOf("month");

// A date as people read it, or, where only its month is known, such as a planned hire's Start to a
// reader not sent its day, that month; anything else as it is.
export const formatDayOrMonth = (value: string): string =>
  dayWords(value) ?? monthWords(value) ?? value;
