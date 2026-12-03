// SPDX-License-Identifier: Apache-2.0

// A Duration column's cells: each holds a length as typed, such as 2 wk, shown as typed or in the
// one unit the column's Show in chooses, and compared and added up by the lengths' sizes.

import {
  type Duration,
  durationIn,
  durationDays,
  durationText,
  type DurationUnit,
  durationUnits,
  durationUnitSchema,
  parseDuration,
  unitDays,
} from "@fathom/shared";
import { decimalTo } from "./numbers.ts";
import { asText, type CellValue, type TableColumn } from "./table-view.ts";

type LengthColumn = Pick<TableColumn<never>, "lengths">;

// An amount of a unit, with a true minus sign for one counting back, such as −1.4 wk.
export const amountText = (
  amount: number,
  unit: DurationUnit,
  places: number,
) => `${amount < 0 ? "−" : ""}${decimalTo(Math.abs(amount), places)} ${unit}`;

// A unit's words: its name, as a Duration column's Unit and Show in offer it, and its words for an
// amount of many and of one, such as 3 weeks or 1 week.
export function unitWords(unit: DurationUnit): {
  label: string;
  name: string;
  one: string;
} {
  switch (unit) {
    case "d":
      return {
        label: "Calendar days",
        name: "calendar days",
        one: "calendar day",
      };
    case "wd":
      return {
        label: "Working days",
        name: "working days",
        one: "working day",
      };
    case "wk":
      return { label: "Weeks", name: "weeks", one: "week" };
    case "mo":
      return { label: "Months", name: "months", one: "month" };
  }
}

// Each unit with its words, in the order the Unit and Show in offer them.
export const durationUnitsShown = durationUnits.map((unit) => ({
  unit,
  ...unitWords(unit),
}));

export const unitName = (unit: DurationUnit): string => unitWords(unit).name;

export const unitsOffered = durationUnitsShown.map(({ unit, label }) => ({
  value: unit,
  label,
}));

// A length in a form or panel: what its field holds, and the unit in the menu beside it.
export interface TypedLength {
  text: string;
  unit: DurationUnit;
}

export const readLength = ({
  text,
  unit,
}: TypedLength): Duration | undefined => {
  const read = parseDuration(text, unit);
  return "duration" in read ? read.duration : undefined;
};

// The menu follows a unit typed in the field.
export const typeLength = (text: string, unit: DurationUnit): TypedLength => ({
  text,
  unit: readLength({ text, unit })?.unit ?? unit,
});

// Leaves the amount alone in the field, its unit in the menu.
export const splitLength = (text: string, unit: DurationUnit): TypedLength => {
  const length = readLength({ text, unit });
  return length === undefined
    ? { text, unit }
    : {
        text: durationText(length).replace(` ${length.unit}`, ""),
        unit: length.unit,
      };
};

// The same amount in the unit chosen, in place of any typed with it.
export const chooseLengthUnit = (
  { text, unit }: TypedLength,
  chosen: string,
): TypedLength => ({
  text: splitLength(text, unit).text,
  unit: durationUnitSchema.parse(chosen),
});

// The length as a cell holds it, or as typed while it can't be read.
export const lengthText = (typed: TypedLength): string => {
  const length = readLength(typed);
  return length === undefined ? typed.text : durationText(length);
};

// The length a cell holds, which is always typed with its unit, or none for an empty cell.
export const lengthOf = (value: CellValue): Duration | undefined => {
  const read = parseDuration(asText(value), "d");
  return "duration" in read ? read.duration : undefined;
};

// A length's size in calendar days, by which lengths in different units sort.
export const lengthDays = (value: CellValue): number => {
  const length = lengthOf(value);
  return length === undefined ? 0 : durationDays(length);
};

// The unit a column's lengths are compared and added up in: the one shown, or else its own.
export const lengthUnit = (column: LengthColumn): DurationUnit =>
  column.lengths?.shown ?? column.lengths?.own ?? "d";

// A cell's length as an amount of the column's unit.
export const lengthIn = (column: LengthColumn, value: CellValue): number => {
  const length = lengthOf(value);
  return length === undefined ? 0 : durationIn(length, lengthUnit(column));
};

// A cell's length as the column shows it: as typed, or in the unit chosen to the places chosen.
export const shownLength = (
  column: LengthColumn,
  value: CellValue,
  places: number,
): string => {
  const shown = column.lengths?.shown;
  const length = lengthOf(value);
  if (shown === undefined || length === undefined) return asText(value);
  return amountText(durationIn(length, shown), shown, places);
};

// A filter's bound, kept in calendar days, in the unit it was typed in, as a whole amount of it, or,
// for one with no unit, in the unit shown to the column's decimal places.
export const shownBound = (
  column: LengthColumn & Pick<TableColumn<never>, "places">,
  days: number,
  typedIn: DurationUnit | undefined,
): string =>
  typedIn === undefined
    ? amountText(
        days / unitDays(lengthUnit(column)),
        lengthUnit(column),
        column.places ?? 0,
      )
    : amountText(Math.round(days / unitDays(typedIn)), typedIn, 0);
