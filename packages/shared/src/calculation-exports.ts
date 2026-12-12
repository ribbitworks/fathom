// SPDX-License-Identifier: Apache-2.0

// What packages/shared offers for calculated columns, re-exported from the package's index.

export {
  type BuiltInDay,
  builtInDayOf,
  builtInDays,
  type Calculation,
  calculatedDay,
  calculatedSpan,
  type CalculatedType,
  calculatedTypes,
  calculationInWords,
  calculationProblem,
  calculationSchema,
  columnsFollowedBy,
  columnsUsed,
  columnsReached,
  followsLine,
  leftMostOf,
  leadsTo,
  type DaySource,
  isBuiltInDay,
  isCalculatedType,
  isTeamCalculatedType,
  type LengthSource,
  planSpanColumns,
  type RowInputs,
  type TeamCalculation,
} from "./calculations.ts";
export { hasPlannedEffort, spanColumnsOf } from "./column-headings.ts";
export { holdsDays } from "./people.ts";
