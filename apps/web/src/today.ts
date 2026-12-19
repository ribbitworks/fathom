// SPDX-License-Identifier: Apache-2.0

// Today as Fathom's time zone has it, the same day for every reader and for the server's checks,
// and the day a page reads as of; and the working days. Both come with the session, which every
// signed-in page reads before it opens, so they are kept here rather than passed down.

import {
  type DaysSeen,
  dayIn,
  dayShown,
  defaultTimeZone,
  knowsTimeZone,
  startingWorkingWeek,
  type Weekday,
} from "@fathom/shared";

let timeZone = defaultTimeZone;

let workingDays: readonly Weekday[] = startingWorkingWeek.workingDays;

// A browser whose time zone data lacks the name, added since it was made, keeps the default.
export function setTimeZone(zone: string): void {
  timeZone = knowsTimeZone(zone) ? zone : defaultTimeZone;
}

// The working days, as the session has them, which calculated columns count working days by.
export function setWorkingDays(days: readonly Weekday[]): void {
  workingDays = days;
}

export const theWorkingDays = (): readonly Weekday[] => workingDays;

// Components, hooks, route loaders and keptFor read today and hand it to the plain helpers they call,
// so a helper agrees with its page's day and its tests can fix one. People's live copies read it
// themselves, being made once a read and shared by every kind of record's views.
// Today as YYYY-MM-DD, worked out once a minute, since every cell of a calculated column asks; a day
// turns on a minute, so it is never late.
let kept: { minute: number; zone: string; day: string } | undefined;

export function today(): string {
  const minute = Math.floor(Date.now() / 60_000);
  if (kept?.minute !== minute || kept.zone !== timeZone) {
    kept = { minute, zone: timeZone, day: dayIn(timeZone) };
  }
  return kept.day;
}

// The day of a moment, such as when something was made, as YYYY-MM-DD.
export const dayOf = (moment: string): string =>
  dayIn(timeZone, new Date(moment));

// The day a page should be shown as of, or undefined for today: only a day the reader's role sees
// the classes of data for.
export const shownDay = (
  asked: string | undefined,
  sees: DaysSeen,
): string | undefined => dayShown(asked, today(), sees);

// Each record's worked-out value, kept while it, today and the working days are the same, since a
// table asks for every cell's value, words and mark each time it draws. The work is given the day.
export function keptFor<Source extends object, Value>(
  work: (source: Source, day: string) => Value,
): (source: Source) => Value {
  const kept = new WeakMap<
    Source,
    { day: string; days: readonly Weekday[]; value: Value }
  >();
  return (source) => {
    const day = today();
    const days = theWorkingDays();
    const found = kept.get(source);
    if (found?.day === day && found.days === days) return found.value;
    const value = work(source, day);
    kept.set(source, { day, days, value });
    return value;
  };
}
