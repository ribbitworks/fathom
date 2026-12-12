// SPDX-License-Identifier: Apache-2.0

// A row's values a calculated column works from: its days and lengths, and for a team size or end
// date the spans of its days, months and cycles, and its efforts and numbers.

import {
  calculatedDay,
  calculatedEndDay,
  calculatedTeamSize,
  columnsUsed,
  cycleMonthsOf,
  cycleSpan,
  featureCycleMonths,
  type Field,
  isBuiltInDay,
  type ReleaseStream,
  type RowInputs,
  spanOfValue,
  type TeamInputs,
  type TeamSizeSettings,
  type TeamSpan,
  widestSpan,
} from "@fathom/shared";
import type { CellSource } from "./cell-kinds.tsx";
import type { LookupTexts } from "./lookup-cells.ts";
import { targetOf } from "./projects.ts";
import { theWorkingDays, today } from "./today.ts";

// A row's days and lengths: its Date and Duration columns', and on People its own Start and End,
// held by their keys.
export const rowInputsOf = (source: CellSource): RowInputs => {
  const days = new Map(Object.entries(source.days ?? {}));
  const lengths = new Map(Object.entries(source.durations ?? {}));
  const ownDay = (key: string) => {
    // eslint-disable-next-line security/detect-object-injection -- one of the fixed dates
    const day = source[key];
    return typeof day === "string" ? day : undefined;
  };
  return {
    day: (column) => (isBuiltInDay(column) ? ownDay(column) : days.get(column)),
    length: (column) => lengths.get(column),
  };
};

// What a page gives its team sizes and end dates: the planning settings, the schedules whose
// cycles its cells may hold, and the values of each lookup's linked records.
export interface TeamSources {
  settings: TeamSizeSettings;
  streams: readonly Pick<ReleaseStream, "id" | "cycles" | "liveCycles">[];
  lookups?: LookupTexts | undefined;
  // What stands in for an Effort nobody typed, such as a proposal's features' total.
  standInEffort?: ((source: object) => number | undefined) | undefined;
}

const ownCycleKeys = new Set(["startCycle", "targetCycle"]);

const textOf = (value: unknown) =>
  typeof value === "string" ? value : undefined;

const orNull = (value: unknown) => textOf(value) ?? null;

// A row's value in a column, held by the column's key or identifier.
const heldIn = <Value>(
  held: Readonly<Record<string, Value>> | undefined,
  column: string,
): Value | undefined =>
  held !== undefined && Object.hasOwn(held, column)
    ? // eslint-disable-next-line security/detect-object-injection -- an own key, checked above
      held[column]
    : undefined;

// Each table's columns by identifier, made once for the columns it has, not for each cell.
const fieldMaps = new WeakMap<readonly Field[], ReadonlyMap<string, Field>>();

const byId = (fields: readonly Field[]) => {
  const found = fieldMaps.get(fields);
  if (found !== undefined) return found;
  const made = new Map(fields.map((field) => [field.id, field]));
  fieldMaps.set(fields, made);
  return made;
};

// The columns a column's values follow: a calculation's inputs, or a lookup's Record column.
export const followedIn =
  (fields: readonly Field[]) =>
  (column: string): readonly string[] => {
    const field = byId(fields).get(column);
    if (field?.calculation != null) return columnsUsed(field.calculation);
    return field?.type === "lookup" && field.lookupVia != null
      ? [field.lookupVia]
      : [];
  };

// A row's spans and amounts, each column's worked out from its own value, or from those it works
// from, such as a Calculated end date's. A column reached again while it is being worked out, in a
// loop of calculated columns the server didn't refuse, has none.
export function teamInputsOf(
  source: CellSource,
  fields: readonly Field[],
  { settings, streams, lookups, standInEffort }: TeamSources,
): TeamInputs {
  const fieldOf = (column: string | null | undefined) =>
    column == null ? undefined : byId(fields).get(column);
  const working = new Set<string>();
  const once = <Value>(column: string, work: () => Value | undefined) => {
    if (working.has(column)) return undefined;
    working.add(column);
    try {
      return work();
    } finally {
      working.delete(column);
    }
  };
  const cycleMonths = (value: string) => {
    const { targetStreamId, targetCycle } = targetOf(value);
    return cycleMonthsOf(targetStreamId, targetCycle, streams);
  };
  const spanOf = (value: unknown): TeamSpan | undefined => {
    const text = textOf(value);
    return text === undefined ? undefined : spanOfValue(text, cycleMonths);
  };
  // A feature's own cycle, either left empty being the other's, as a cycle column always shows one.
  const ownCycle = (column: string) => {
    const months = featureCycleMonths(
      {
        startStreamId: orNull(source.startStreamId),
        startCycle: orNull(source.startCycle),
        targetStreamId: orNull(source.targetStreamId),
        targetCycle: orNull(source.targetCycle),
      },
      streams,
    )?.[column === "startCycle" ? "first" : "last"];
    return months === undefined ? undefined : cycleSpan(months, months);
  };
  const lookedUp = (field: Field) => {
    const via = fieldOf(field.lookupVia);
    if (via?.linkedTable == null || field.lookupShows == null) {
      return undefined;
    }
    const cellValue = lookups?.(via.linkedTable, field.lookupShows)?.cellValue;
    if (cellValue === undefined) return undefined;
    return widestSpan(
      (heldIn(source.linked, via.id) ?? [])
        .flatMap((id) => [cellValue(id)].flat())
        .flatMap((value) => spanOf(value) ?? []),
    );
  };
  const inputs: TeamInputs = {
    ends: (column) => {
      const field = fieldOf(column);
      if (field === undefined) {
        return ownCycleKeys.has(column)
          ? ownCycle(column)
          : spanOf(heldIn(source, column));
      }
      const { calculation } = field;
      switch (field.type) {
        case "date":
          return spanOf(heldIn(source.days, column));
        case "lookup":
          return lookedUp(field);
        case "calculated_date": {
          const day =
            calculation == null
              ? undefined
              : calculatedDay(
                  calculation,
                  rowInputsOf(source),
                  today(),
                  theWorkingDays(),
                );
          return day !== undefined && "day" in day
            ? spanOf(day.day)
            : undefined;
        }
        case "calculated_end_date":
          return calculation == null
            ? undefined
            : once(column, () =>
                spanOf(
                  calculatedEndDay(calculation, inputs, today(), settings)?.day,
                ),
              );
        default:
          return undefined;
      }
    },
    amount: (column) => {
      if (column === "estimateHours") {
        return typeof source.estimateHours === "number"
          ? source.estimateHours
          : standInEffort?.(source);
      }
      const field = fieldOf(column);
      switch (field?.type) {
        case "effort":
          return heldIn(source.efforts, column);
        case "number":
          return heldIn(source.numbers, column);
        case "calculated_team_size": {
          const { calculation } = field;
          return calculation == null
            ? undefined
            : once(
                column,
                () =>
                  calculatedTeamSize(calculation, inputs, today(), settings)
                    ?.people,
              );
        }
        default:
          return undefined;
      }
    },
  };
  return inputs;
}
