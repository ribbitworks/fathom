// SPDX-License-Identifier: Apache-2.0

// The day a page shows a reader, and the day or month a saved view may keep on a page showing one,
// such as a reorganization's first day on People.

import { type ClassAccess, seesView } from "./data-classes.ts";
import { monthOf } from "./days.ts";
import {
  type FixedViewTable,
  isFixedTable,
  type ViewTable,
} from "./view-tables.ts";

export type KeptTime = "day" | "month";

const keptTimes: Record<FixedViewTable, KeptTime | undefined> = {
  people: "day",
  features: undefined,
  activities: undefined,
  projects: undefined,
  proposals: undefined,
  customers: undefined,
  milestones: undefined,
  releases: undefined,
  cycles: undefined,
  "release-streams": undefined,
  lists: undefined,
  "feature-assignments": "month",
  capacity: "month",
  "org-chart": "day",
  accounts: undefined,
  roles: undefined,
  "data-classes": undefined,
  drafts: undefined,
};

// Whether a table's saved views may keep the day it shows, or the month, or neither; a private
// page's keep neither.
export const keptTimeOf = (table: ViewTable): KeptTime | undefined =>
  // The table is one of the fixed tables, each named in the record.
  // eslint-disable-next-line security/detect-object-injection
  isFixedTable(table) ? keptTimes[table] : undefined;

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

// The day a saved view keeps, as a reader is sent it: a month always, as its first day, and a day
// only where the reader's role sees people then, so a view says nothing of a plan its reader can't
// see.
export function keptDaySent(
  table: ViewTable,
  day: string | undefined,
  today: string,
  sees: DaysSeen,
): string | undefined {
  const time = keptTimeOf(table);
  if (day === undefined || time === undefined) return undefined;
  if (time === "month") return day === `${monthOf(day)}-01` ? day : undefined;
  if (day === today) return day;
  return dayShown(day, today, sees);
}
