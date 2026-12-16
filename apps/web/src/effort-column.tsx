// SPDX-License-Identifier: Apache-2.0

// A column of effort, built-in or added.

import {
  type EffortConversions,
  effortUnitSchema,
  enteredHours,
  exactEffort,
  largestEffortHours,
  largestIn,
  roundedUpTo,
  shownEffort,
  startingEffortConversions,
  typedNumber,
} from "@fathom/shared";
import { EffortCell } from "./effort-cell.tsx";
import { effortColumnUnits, hoursWords, unitLabel } from "./effort.ts";
import { decimalUpTo } from "./numbers.ts";
import type { Column, GridRecord } from "./record-table.ts";
import { StandInCell, standInSource } from "./stand-in-source.tsx";
import type { ColumnUnit } from "./table-view.ts";

// Estimates are rough, so their amounts show no more than two decimal places, rounded up.
const effortPlaces = [0, 1, 2];
const effortPlacesAtFirst = 2;
// What floating point leaves of an amount that was not rounded, far below any place shown.
const roundingLeft = 1e-9;

const labelled = (
  unit: (typeof effortColumnUnits)[number],
  conversions: EffortConversions,
) => ({ ...unit, label: unitLabel(unit, conversions) });

// Where a column's effort is held: the hours a record, or a draft's live values, hold, and the
// change that keeps hours, or none.
export interface EffortHeld<Change> {
  hoursIn: (holder: object) => number | null | undefined;
  saved: (hours: number | null) => Change;
}

// What stands in for effort nobody typed, such as a proposal's features' total: its hours, if any,
// what it comes from, such as Features, and that source's parts, each with its own hours.
export interface EffortStandIn {
  hoursIn: (holder: object) => number | undefined;
  from: string;
  parts: (holder: object) => readonly { name: string; hours: number }[];
}

// A number column of effort, kept in hours and shown in the unit the view names, in which it is typed.
// Without the conversions, as for a draft's details, it is offered in hours alone, which need none.
export function effortColumn<
  Rec extends GridRecord & { draft?: { live: object } | undefined },
  Change,
>(
  column: Column<Rec, Change>,
  { hoursIn, saved }: EffortHeld<Change>,
  conversions: EffortConversions | undefined,
  {
    addedUpAtFirst = false,
    standIn,
  }: { addedUpAtFirst?: boolean; standIn?: EffortStandIn | undefined } = {},
): Column<Rec, Change> {
  const [hours, ...others] = effortColumnUnits;
  const converting = conversions ?? startingEffortConversions;
  const shownIn = (unit: ColumnUnit, places: number): Column<Rec, Change> => {
    const effortUnit = effortUnitSchema.catch(hours.key).parse(unit.key);
    const amountOf = (held: number) =>
      shownEffort(held, effortUnit, converting);
    const inUnit = (holder: object) => {
      const held = hoursIn(holder);
      return typeof held === "number" ? String(amountOf(held)) : "";
    };
    const shownAmount = (held: number) =>
      decimalUpTo(roundedUpTo(amountOf(held), places), places);
    const cellOf = (held: number) => {
      const amount = roundedUpTo(amountOf(held), places);
      const exact = exactEffort(held, effortUnit, converting);
      return (
        <EffortCell
          shown={decimalUpTo(amount, places)}
          amount={amount}
          unit={unit}
          hours={hoursWords(held, Math.abs(amount - exact) > roundingLeft)}
        />
      );
    };
    const shownColumn: Column<Rec, Change> = {
      ...column,
      unit,
      least: 0,
      most: largestIn(largestEffortHours, effortUnit, converting),
      // Hours add up, shown in the unit the column is, rounded up as its cells are, those stood in
      // with those typed, as sorting and filtering take them.
      sum: {
        amount: (record) => hoursIn(record) ?? standIn?.hoursIn(record) ?? null,
        shown: shownAmount,
        ...(addedUpAtFirst ? { atFirst: true } : {}),
      },
      value: inUnit,
      live: (draft) => inUnit(draft.live),
      change: (value) => {
        const typed = typedNumber(value as string);
        return saved(
          typed === undefined
            ? null
            : enteredHours(typed, effortUnit, converting),
        );
      },
      content: (record) => {
        const held = hoursIn(record);
        return typeof held === "number" ? cellOf(held) : null;
      },
      ...(standIn === undefined
        ? {}
        : {
            standIn: (record: Rec) => {
              const held = standIn.hoursIn(record);
              return held === undefined ? "" : String(amountOf(held));
            },
            standInContent: (record: Rec) => {
              const held = standIn.hoursIn(record);
              const source = standInSource({ ...shownColumn, places }, record);
              return held === undefined || source === undefined ? null : (
                <StandInCell
                  shown={`${shownAmount(held)} ${unit.code}`}
                  source={source}
                />
              );
            },
            standInFrom: {
              label: standIn.from,
              tip: (record: Rec) =>
                standIn
                  .parts(record)
                  .map(
                    ({ name, hours: held }) => `${name} ${shownAmount(held)}`,
                  )
                  .join(", "),
            },
          }),
    };
    return shownColumn;
  };
  return {
    ...shownIn(hours, effortPlacesAtFirst),
    // Breaking down by effort counts only whether records have an estimate, which says little.
    breaksDown: false,
    units: {
      offered:
        conversions === undefined
          ? [hours]
          : [
              labelled(hours, conversions),
              ...others.map((unit) => labelled(unit, conversions)),
            ],
      places: { offered: effortPlaces, starting: effortPlacesAtFirst },
      shownIn,
    },
  };
}
