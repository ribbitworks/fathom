// SPDX-License-Identifier: Apache-2.0

// Days, moments and months as people read them, in their own language, each with its year.

import { isMonth, parseDay } from "@fathom/shared";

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

const moment = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

// A moment, such as when something was saved, as people read it where they are, with its year and
// time.
export function formatMoment(value: string): string {
  return moment.format(new Date(value));
}

// The day of a moment, such as when something was saved, as people read it where they are, with its
// year.
export function formatMomentDay(moment: string): string {
  return momentDay.format(new Date(moment));
}

const moment = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

// A moment, such as when something happened, as people read it where they are, with its year and
// time of day.
export function formatMoment(at: string): string {
  return moment.format(new Date(at));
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

// A date as people read it, or, where only its month is known, such as a planned hire's Start to a
// reader not sent its day, that month.
export const formatDayOrMonth = (value: string): string =>
  isMonth(value) ? formatMonth(value) : formatDay(value);

interface Expected {
  expected: string;
  undated?: true | undefined;
}

// When a planned hire is expected: its month, or no target date when that month comes from none,
// since it would move with the day shown.
export const expectedWords = ({ expected, undated }: Expected): string =>
  undated === true ? "no target date" : `expected ${formatMonth(expected)}`;

// What marks a planned hire, with when it is expected.
export const plannedWords = (planned: Expected): string =>
  `Planned, ${expectedWords(planned)}`;
