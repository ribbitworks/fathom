// SPDX-License-Identifier: Apache-2.0

// The days a change to a person gives Position, Has reports and the values of columns that change
// over time, checked as a change of manager's day is, and a person's draft as it stands on another
// day. Part of the data access layer.

import { fieldOfValue } from "@fathom/db";
import {
  askedColumnIds,
  changesValuesOn,
  type ClassAccess,
  type PersonChange,
} from "@fathom/shared";
import { BadRequestError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { readDatedValues } from "./dated-reads.ts";
import { todaysDetails } from "./dated-values.ts";
import { type ColumnInfo, valueField } from "./values.ts";

// A field that changes over time, and the field its day is kept in.
export type DatedDayField = readonly [field: string, dayField: string];

// Each built-in detail that changes over time, with the field its day is kept in.
export const datedDayFields: readonly DatedDayField[] = [
  ["positionId", "positionFrom"],
  ["isManager", "isManagerFrom"],
];

const valueDayPrefix = "valueFrom:";

// The field the day of a value in a column that changes over time is kept in, as positionFrom is
// Position's.
export const valueDayField = (fieldId: string): string =>
  `${valueDayPrefix}${fieldId}`;

// Each detail and column given that changes over time, with the field its day is kept in.
export const datedDayFieldsOf = (
  columns: readonly Pick<ColumnInfo, "id" | "dated">[],
): DatedDayField[] => [
  ...datedDayFields,
  ...columns.flatMap(({ id, dated }): DatedDayField[] =>
    dated ? [[valueField(id), valueDayField(id)]] : [],
  ),
];

// Taking back a plan changes only its day, which is still a change of its detail or value.
export const detailOfField = (field: string): string =>
  datedDayFields.find(([, dayField]) => dayField === field)?.[0] ??
  (field.startsWith(valueDayPrefix)
    ? valueField(field.slice(valueDayPrefix.length))
    : field);

// The dated fields a record gives a day for, with their day fields.
export const datedDayFieldsIn = (record: Recorded): DatedDayField[] =>
  Object.keys(record).flatMap((dayField): DatedDayField[] => {
    const field = detailOfField(dayField);
    return field === dayField ? [] : [[field, dayField]];
  });

// A change's fields as the dated details and values are found in it: each detail it names, each
// column's value it asks for by the value's field, and each column's day by the day's field. A day is
// refused for a column that doesn't change over time.
export function datedChangeOf(
  change: PersonChange,
  columns: readonly Pick<ColumnInfo, "id" | "dated">[],
): Recorded {
  const dated = new Set(
    columns.flatMap(({ id, dated: changes }) => (changes ? [id] : [])),
  );
  const days = Object.entries(change.valuesFrom ?? {});
  if (days.some(([fieldId]) => !dated.has(fieldId))) {
    throw new BadRequestError("This column doesn't change over time");
  }
  return {
    ...change,
    ...Object.fromEntries(
      askedColumnIds(change).map((fieldId) => [valueField(fieldId), true]),
    ),
    ...Object.fromEntries(
      days.map(([fieldId, day]) => [valueDayField(fieldId), day]),
    ),
  };
}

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
    dated = datedDayFields,
  }: {
    start: string | null;
    end: string | null;
    added: boolean;
    // The day each detail in force today took effect from.
    current?: ReadonlyMap<string, string | null>;
    // The fields that change over time, with their day fields.
    dated?: readonly DatedDayField[];
  },
  today: string,
): Recorded {
  const days: Recorded = {};
  for (const [field, dayField] of dated) {
    // The fields are Position's, Has reports' and dated columns' own.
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
    dated = datedDayFields,
  }: {
    day: string;
    today: string;
    planned?: ReadonlyMap<string, readonly { fromDate: string }[]> | undefined;
    dated?: readonly DatedDayField[];
  },
): Recorded {
  const notInForce = new Set<string>(
    dated.flatMap(([field, dayField]) => {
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

// The dated details and values a changed draft gives a day for but holds no value of, since it
// keeps only what differs from today, as a plan taken back by choosing today's value again does.
const detailsHeldAsToday = (draft: Draft): string[] =>
  draft.action === "changed"
    ? datedDayFieldsIn(draft.fields).flatMap(([field]) =>
        field in draft.fields ? [] : [field],
      )
    : [];

// A draft on another day, holding today's value of each dated detail it gives only a day for, which
// differs from the value on that day.
export function withDetailsHeld(draft: Draft, today: Recorded): Draft {
  const held = detailsHeldAsToday(draft);
  if (held.length === 0) return draft;
  return {
    ...draft,
    fields: {
      // The fields are the dated details' own.
      // eslint-disable-next-line security/detect-object-injection
      ...Object.fromEntries(held.map((field) => [field, today[field] ?? null])),
      ...draft.fields,
    },
  };
}

// People's drafts on another day, each with today's value of a dated detail or value it gives only a
// day for.
export async function withTodaysDetails(
  reader: Pick<Transaction, "select">,
  drafts: ReadonlyMap<string, Draft>,
  today: string,
): Promise<Map<string, Draft>> {
  const held = [...drafts].flatMap(([id, draft]) =>
    detailsHeldAsToday(draft).map((field) => [id, field] as const),
  );
  const ids = [...new Set(held.map(([id]) => id))];
  const todays = await todaysDetails(reader, ids, today);
  const columnIds = [
    ...new Set(held.flatMap(([, field]) => fieldOfValue(field) ?? [])),
  ];
  if (columnIds.length > 0) {
    const values = await readDatedValues(reader, ids, columnIds, today);
    for (const [id, own] of values) {
      // Every person whose value is read has today's details read too.
      const details = todays.get(id) as Recorded;
      for (const [columnId, value] of own) {
        details[valueField(columnId)] = value;
      }
      todays.set(id, details);
    }
  }
  return new Map(
    [...drafts].map(([id, draft]): [string, Draft] => [
      id,
      withDetailsHeld(draft, todays.get(id) ?? {}),
    ]),
  );
}

const comingValuePrefix = "comingValue:";
const comingDayPrefix = "comingValueFrom:";

// The fields a column's coming value and its day are sent in.
export const comingValueField = (fieldId: string) =>
  `${comingValuePrefix}${fieldId}`;
export const comingDayField = (fieldId: string) =>
  `${comingDayPrefix}${fieldId}`;

// The column a coming value's field or its day's field is for, or null for any other field.
export const columnOfComing = (field: string): string | null =>
  field.startsWith(comingDayPrefix)
    ? field.slice(comingDayPrefix.length)
    : field.startsWith(comingValuePrefix)
      ? field.slice(comingValuePrefix.length)
      : null;

// The column any of its fields is for, its value's, its day's, or its coming value's or day's, or
// null for any other field.
export const columnOfField = (field: string): string | null =>
  fieldOfValue(detailOfField(field)) ?? columnOfComing(field);
