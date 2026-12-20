// SPDX-License-Identifier: Apache-2.0

// Where a person's links between People and the Org chart open, so each finds them.

import { leftBy, type Person } from "@fathom/shared";
import type { ChartSearch } from "./org-chart.ts";

// Someone who has left shows on People and the Org chart only with Show departed.
export const departedShown = (
  person: Parameters<typeof leftBy>[0],
  today: string,
): { departed?: "shown" } =>
  leftBy(person, today) ? { departed: "shown" } : {};

// The chart draws those employed on the day it shows, so someone not yet started is found on their
// start day, for a role that may show the chart then, and has no link otherwise.
export function orgChartSearchOf(
  person: Pick<Person, "employeeId" | "startDate" | "endDate">,
  today: string,
  laterDays: boolean,
): Pick<ChartSearch, "person" | "day" | "departed"> | undefined {
  const { startDate } = person;
  const starts =
    typeof startDate === "string" && startDate > today ? startDate : undefined;
  if (starts !== undefined && !laterDays) return undefined;
  return {
    person: person.employeeId,
    ...(starts === undefined ? {} : { day: starts }),
    ...departedShown(person, today),
  };
}
