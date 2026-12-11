// SPDX-License-Identifier: Apache-2.0

// A column's value as a row of the values tables holds it, for columns holding one value each. Part
// of the data access layer.

import { durationUnitSchema } from "@fathom/shared";
import type { FieldValue } from "./values.ts";

// What a row of field_values or dated_values holds for a column holding one value, with the
// column's type, which tells an Effort column's hours from a Number column's number.
export interface SingleValueRow {
  type: string;
  linkAddress: string | null;
  linkText: string | null;
  note: string | null;
  number: number | null;
  flag: boolean | null;
  text: string | null;
  date: string | null;
  durationAmount: number | null;
  durationUnit: string | null;
}

// A row's one value: the database lets a row hold only one.
export function singleValue(row: SingleValueRow): FieldValue {
  if (row.durationAmount !== null) {
    return {
      amount: row.durationAmount,
      unit: durationUnitSchema.parse(row.durationUnit),
    };
  }
  if (row.date !== null) return { date: row.date };
  if (row.text !== null) return { text: row.text };
  if (row.flag !== null) return true;
  if (row.number !== null) {
    return row.type === "effort" ? { hours: row.number } : row.number;
  }
  if (row.note !== null) return row.note;
  return { address: String(row.linkAddress), text: String(row.linkText) };
}

// Whether a row holds a value of a column holding one value, rather than nothing, as a dated row
// emptying a column from its day does.
export const heldOnce = (row: SingleValueRow): boolean =>
  [
    row.linkAddress,
    row.note,
    row.number,
    row.flag,
    row.text,
    row.date,
    row.durationAmount,
  ].some((held) => held !== null);
