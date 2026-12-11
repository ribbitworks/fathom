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
  type ActivityEndSources,
  activitySpanEnd,
  calculatedEndDay,
  calculatedTeamSize,
  cycleSpan,
  peopleAllocated,
  type SpanEnd,
  teamGap,
  type TeamGap,
  type TeamInputs,
  teamEndDay,
  teamSize,
  type TeamSize,
  teamSizeSchema,
  type TeamSpan,
} from "./team-size.ts";
