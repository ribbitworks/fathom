// SPDX-License-Identifier: Apache-2.0

// The days a change to a person gives the details that change over time, Position and Has reports,
// checked as a change of manager's day is. Part of the data access layer.

import { valueField } from "@fathom/db";
import { changesValuesOn, type ClassAccess } from "@fathom/shared";
import { BadRequestError } from "../errors.ts";
import type { Recorded } from "./draft-records.ts";

// A detail that changes over time, with the field its day is kept in.
export type DayFields = readonly (readonly [string, string])[];

// The built-in details that change over time, with the fields their days are kept in.
export const datedDayFields: DayFields = [
  ["positionId", "positionFrom"],
  ["isManager", "isManagerFrom"],
];

// The field a dated column's day is kept in, beside its value's.
export const valueFromField = (fieldId: string) => `valueFrom:${fieldId}`;

// The column a day field keeps the day of, or null for a built-in detail's or another field.
export const fieldOfDay = (field: string): string | null =>
  field.startsWith("valueFrom:") ? field.slice("valueFrom:".length) : null;

// Every detail that changes over time: the built-in ones, and each column that does.
export const datedDayFieldsOf = (
  columns: readonly { id: string; dated: boolean }[],
): DayFields => [
  ...datedDayFields,
  ...columns.flatMap(({ id, dated }): (readonly [string, string])[] =>
    dated ? [[valueField(id), valueFromField(id)]] : [],
  ),
];

// The dated details a draft's fields give a day for: the built-in ones, and each column's day kept.
export const dayFieldsIn = (fields: Readonly<Record<string, unknown>>): DayFields => [
  ...datedDayFields,
  ...Object.keys(fields).flatMap((field): (readonly [string, string])[] => {
    const fieldId = fieldOfDay(field);
    return fieldId === null ? [] : [[valueField(fieldId), field]];
  }),
];

// The days a change gives its dated details, to keep in the draft: a detail changed with no day, or
// with today, takes effect today and keeps none, so a day kept from an earlier change goes. A day comes
// only with its detail, and another day needs the role's right to change values then, within the
// person's employment, and someone already added, since one drafted to be added has no values before.
export function datedDays(
  actor: ClassAccess,
  change: Readonly<Record<string, unknown>>,
  {
    start,
    end,
    added,
    current = new Map(),
  }: {
    start: string | null;
    end: string | null;
    added: boolean;
    // The day each detail in force today took effect from.
    current?: ReadonlyMap<string, string | null>;
  },
  today: string,
  dayFields: DayFields = datedDayFields,
): Recorded {
  const days: Recorded = {};
  for (const [field, dayField] of dayFields) {
    // The fields are the fixed ones named above.
    /* eslint-disable security/detect-object-injection */
    const day = change[dayField];
    if (change[field] === undefined) {
      if (day !== undefined) {
        throw new BadRequestError("A day comes only with the change it dates");
      }
      continue;
    }
    if (typeof day !== "string" || day === today) {
      days[dayField] = undefined;
      continue;
    }
    if (added) {
      throw new BadRequestError(
        "Someone not yet added takes their values from their start",
      );
    }
    if (!changesValuesOn(actor, day, today)) {
      throw new BadRequestError(
        day > today
          ? "This role can't plan this change on a later day"
          : "This role can't make this change on an earlier day",
      );
    }
    // A change takes the place of the value in force today, never one before it, as a line's does.
    const currentFrom = current.get(field);
    if (typeof currentFrom === "string" && day < currentFrom) {
      throw new BadRequestError(
        `This value has been in force since ${currentFrom}. Choose a day from then`,
      );
    }
    if (start !== null && day < start) {
      throw new BadRequestError(
        `This person starts on ${start}. Choose a day from then`,
      );
    }
    if (end !== null && day > end) {
      throw new BadRequestError(
        `This person's end date is ${end}. Choose a day by then`,
      );
    }
    days[dayField] = day;
    /* eslint-enable security/detect-object-injection */
  }
  return days;
}

// A changed person's draft fields as they stand on a day: a dated detail counts from its day, or
// from today with none, until a row the person already has from a later day, so a change from a
// later day is no draft on the days before, nor after a plan already approved past it.
export function datedFieldsOn(
  fields: Recorded,
  {
    day,
    today,
    planned,
  }: {
    day: string;
    today: string;
    planned?: ReadonlyMap<string, readonly { fromDate: string }[]> | undefined;
  },
  dayFields: DayFields = datedDayFields,
): Recorded {
  const notInForce = new Set<string>(
    dayFields.flatMap(([field, dayField]) => {
      // The fields are the dated details' own.
      // eslint-disable-next-line security/detect-object-injection
      const given = fields[dayField];
      const from = typeof given === "string" ? given : today;
      const overridden = (planned?.get(field) ?? []).some(
        ({ fromDate }) => fromDate > from && fromDate <= day,
      );
      return (field in fields || dayField in fields) &&
        (day < from || overridden)
        ? [field, dayField]
        : [];
    }),
  );
  return Object.fromEntries(
    Object.entries(fields).filter(([field]) => !notInForce.has(field)),
  );
}
