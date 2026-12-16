// SPDX-License-Identifier: Apache-2.0

// The fields of a person that change over time, and the fields their days are kept in. Part of the
// data access layer.

import { datedBuiltIns, valueField } from "@fathom/db";
import { valueOfDay } from "@fathom/shared";

// A field that changes over time, and the field its day is kept in.
export type DatedDayField = readonly [field: string, dayField: string];

// Each built-in detail that changes over time, with the field its day is kept in.
export const datedDayFields: readonly DatedDayField[] = [...valueOfDay].flatMap(
  ([dayField, field]) =>
    Object.hasOwn(datedBuiltIns, field) ? [[field, dayField] as const] : [],
);

const valueDayPrefix = "valueFrom:";

// The field the day of a value in a column that changes over time is kept in, as positionFrom is
// Position's.
export const valueDayField = (fieldId: string): string =>
  `${valueDayPrefix}${fieldId}`;

// Taking back a plan changes only its day, which is still a change of its detail or value.
export const detailOfField = (field: string): string =>
  datedDayFields.find(([, dayField]) => dayField === field)?.[0] ??
  (field.startsWith(valueDayPrefix)
    ? valueField(field.slice(valueDayPrefix.length))
    : field);

// The value a day goes with, whether it changes over time or not, or any other field itself.
export const valueGoingWith = (field: string): string =>
  valueOfDay.get(field) ?? detailOfField(field);
