// SPDX-License-Identifier: Apache-2.0

// Who would still report to a manager after their end date, and the warning after that date until
// each has a new manager.

import { addDays, leftBy, type Person } from "@fathom/shared";
import { formatDay } from "./day-formats.ts";

// A count of reports in words, such as 1 report or 3 reports.
export const reportsCounted = (count: number): string =>
  `${String(count)} ${count === 1 ? "report" : "reports"}`;

// How many of a manager's reports are still employed after the manager's last day, with no new
// manager coming by the day after.
export function reportsAfterLeaving(
  reports: readonly Person[],
  managerId: string,
  lastDay: string,
): number {
  const after = addDays(lastDay, 1);
  return reports.filter((report) => {
    const coming = report.comingManager?.id;
    const from = report.comingFrom;
    return (
      !leftBy(report, after) &&
      !(
        coming !== undefined &&
        coming !== managerId &&
        typeof from === "string" &&
        from <= after
      )
    );
  }).length;
}

export interface LeavingWarning {
  words: string;
  spoken: string;
}

// The warning after each manager's end date while people would still report to them after it,
// among the people given, each person's reports found once for every row asking.
export function leavingWarnings(
  people: readonly Person[],
): (manager: Person) => LeavingWarning | undefined {
  const reportsOf = new Map<string, Person[]>();
  for (const person of people) {
    if (person.manager === undefined || person.manager === null) continue;
    const reports = reportsOf.get(person.manager.id) ?? [];
    reports.push(person);
    reportsOf.set(person.manager.id, reports);
  }
  return ({ id, endDate, preferredName }) => {
    if (typeof endDate !== "string") return undefined;
    const count = reportsAfterLeaving(reportsOf.get(id) ?? [], id, endDate);
    if (count === 0) return undefined;
    const who = count === 1 ? "person still reports" : "people still report";
    return {
      words: reportsCounted(count),
      spoken: `${String(count)} ${who} to ${preferredName} after ${formatDay(endDate)}. Give them a new manager.`,
    };
  };
}
