// SPDX-License-Identifier: Apache-2.0

// Today as Fathom's time zone has it, the same day for every reader and for the server's checks,
// and the day a page reads as of; and the working days, which come with the session too.
// The time zone comes with the session, which every signed-in page reads before it opens. Pages
// work out today in plain functions as well as components, so it is kept here rather than passed
// down.

import {
  dayIn,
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
export function shownDay(
  asked: string | undefined,
  sees: { otherDates: boolean; futureDates: boolean },
): string | undefined {
  if (asked === undefined || asked === today() || !sees.otherDates) {
    return undefined;
  }
  return asked > today() && !sees.futureDates ? undefined : asked;
}
