// SPDX-License-Identifier: Apache-2.0

// The day a page shows a reader, and the day or month a saved view may keep on a page showing one,
// such as a reorganization's first day on People.

import { type ClassAccess, seesView } from "./data-classes.ts";
import type { ViewTable } from "./view-tables.ts";

export type KeptTime = "day" | "month";

const keptTimes = new Map<ViewTable, KeptTime>([
  ["people", "day"],
  ["org-chart", "day"],
  ["capacity", "month"],
  ["feature-assignments", "month"],
]);

// Whether a table's saved views may keep the day it shows, or the month, or neither.
export const keptTimeOf = (table: ViewTable): KeptTime | undefined =>
  keptTimes.get(table);

// Which days other than today a role sees people on.
export interface DaysSeen {
  otherDates: boolean;
  futureDates: boolean;
}

export const daysSeenBy = (access: ClassAccess): DaysSeen => ({
  otherDates: seesView("orgChartOtherDates", access),
  futureDates: seesView("orgChartFutureDates", access),
});

// The day a page shows people as of, or undefined for today: only a day the reader's role sees the
// classes of data for.
export function dayShown(
  asked: string | undefined,
  today: string,
  sees: DaysSeen,
): string | undefined {
  if (asked === undefined || asked === today || !sees.otherDates) {
    return undefined;
  }
  return asked > today && !sees.futureDates ? undefined : asked;
}

// The day a saved view keeps, as a reader is sent it: a month always, and a day only where the
// reader's role sees people then, so a view says nothing of a plan its reader can't see.
export function keptDaySent(
  table: ViewTable,
  day: string | undefined,
  today: string,
  sees: DaysSeen,
): string | undefined {
  const time = keptTimeOf(table);
  if (day === undefined || time === undefined) return undefined;
  if (time === "month" || day === today) return day;
  return dayShown(day, today, sees);
}
