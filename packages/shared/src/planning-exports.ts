// SPDX-License-Identifier: Apache-2.0

// The forecast of work and the team-size rule, gathered here so the package's index stays one file
// under the size limit.

export {
  type Coverage,
  coverageByMonth,
  type CoveredMonth,
  effortNeeded,
  isForecast,
  cycleMonthsOf,
  cycleOf,
  focusedHours,
  plannedMonths,
  type WorkPlan,
  allocationHours,
  hoursAllocated,
  remainingHours,
} from "./forecast.ts";
export {
  cycleSpan,
  type SpanEnd,
  teamSize,
  type TeamSize,
  type TeamSpan,
} from "./team-size.ts";
