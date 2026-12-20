// SPDX-License-Identifier: Apache-2.0

// The days a change to a person gives Position, Has reports and the values of columns that change
// over time, checked as a change of manager's day is, and a person's draft as it stands on another
// day. Part of the data access layer.

import { fieldOfValue } from "@fathom/db";
import {
  askedColumnIds,
  builtInFieldNames,
  changesNotBefore,
  changesValuesOn,
  dayInWords,
  type ClassAccess,
  columnOfComing,
  named,
  notAfterEnd,
  notBeforeStart,
  notOnOtherDay,
  type PersonChange,
} from "@fathom/shared";
import { BadRequestError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import {
  type Draft,
  type Recorded,
  eachShown,
  same,
  withShared,
} from "./draft-records.ts";
import {
  type DatedDayField,
  datedDayFields,
  detailOfField,
  valueDayField,
} from "./dated-fields.ts";
import { readDatedValues } from "./dated-reads.ts";
import { todaysDetails } from "./dated-values.ts";
import { type ColumnInfo, valueField } from "./values.ts";

// Each detail and column given that changes over time, with the field its day is kept in.
export const datedDayFieldsOf = (
  columns: readonly Pick<ColumnInfo, "id" | "dated">[],
): DatedDayField[] => [
  ...datedDayFields,
  ...columns.flatMap(({ id, dated }): DatedDayField[] =>
    dated ? [[valueField(id), valueDayField(id)]] : [],
  ),
];

// The dated fields a record gives a day for, with their day fields.
export const datedDayFieldsIn = (record: Recorded): DatedDayField[] =>
  Object.keys(record).flatMap((dayField): DatedDayField[] => {
    const field = detailOfField(dayField);
    return field === dayField ? [] : [[field, dayField]];
  });

// The day each dated field a record gives a day for takes effect, with the day's field; a day field
// held without a day, as a change taking effect today leaves it before it is stored, gives none.
export const datedDaysIn = (
  record: Recorded,
): [field: string, dayField: string, day: string][] =>
  datedDayFieldsIn(record).flatMap(([field, dayField]) => {
    // The day field is one the record holds, named just above.
    // eslint-disable-next-line security/detect-object-injection
    const day = record[dayField];
    return typeof day === "string" ? [[field, dayField, day]] : [];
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
    throw new BadRequestError("This column doesn't change over time.");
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
    columns,
    current = new Map(),
    dated = datedDayFields,
  }: {
    start: string | null;
    end: string | null;
    added: boolean;
    // The columns whose values change over time, which a refusal names.
    columns: readonly Pick<ColumnInfo, "id" | "name">[];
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
        throw new BadRequestError("A day comes only with the change it dates.");
      }
      continue;
    }
    if (typeof day !== "string" || day === today) {
      days[dayField] = undefined;
      continue;
    }
    if (added) {
      throw new BadRequestError(
        "Changes to someone not yet added take effect on their start date.",
      );
    }
    refuseDay(actor, field, day, { start, end, columns, current }, today);
    days[dayField] = day;
    /* eslint-enable security/detect-object-injection */
  }
  return days;
}

// Refuses a dated detail's day that the role may not change values on, before the day the value in
// force today began, since a change takes its place and never one before it, as a line's does, or
// outside the person's employment.
function refuseDay(
  actor: ClassAccess,
  field: string,
  day: string,
  {
    start,
    end,
    columns,
    current,
  }: {
    start: string | null;
    end: string | null;
    columns: readonly Pick<ColumnInfo, "id" | "name">[];
    current: ReadonlyMap<string, string | null>;
  },
  today: string,
): void {
  const name = named(
    builtInFieldNames.get(field) ??
      columns.find(({ id }) => valueField(id) === field)?.name,
  );
  if (!changesValuesOn(actor, day, today)) {
    throw new BadRequestError(notOnOtherDay(name, day > today));
  }
  const currentFrom = current.get(field);
  if (typeof currentFrom === "string" && day < currentFrom) {
    throw new BadRequestError(changesNotBefore(name, dayInWords(currentFrom)));
  }
  if (start !== null && day < start) {
    throw new BadRequestError(notBeforeStart(dayInWords(start)));
  }
  if (end !== null && day > end) {
    throw new BadRequestError(notAfterEnd(dayInWords(end)));
  }
}

// Refuses a person's draft giving a dated detail or value a day a fresh change couldn't, checking
// only those whose value or day it changes from the person before it, as a manager's line is.
export function refuseDraftedDays(
  actor: ClassAccess,
  before: Recorded,
  after: Recorded,
  bounds: {
    start: string | null;
    end: string | null;
    columns: readonly Pick<ColumnInfo, "id" | "name" | "dated">[];
    // The day each detail in force today took effect from, if the person has any yet.
    current: ReadonlyMap<string, string | null> | undefined;
  },
  today: string,
): void {
  const current = bounds.current ?? new Map<string, string | null>();
  for (const [field, dayField] of datedDayFieldsOf(bounds.columns)) {
    // The fields are Position's, Has reports' and dated columns' own.
    /* eslint-disable security/detect-object-injection */
    const day = after[dayField];
    if (
      typeof day !== "string" ||
      (same(after[field], before[field]) && day === before[dayField])
    ) {
      continue;
    }
    /* eslint-enable security/detect-object-injection */
    refuseDay(actor, field, day, { ...bounds, current }, today);
  }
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
    withShared(draft)
      .flatMap(detailsHeldAsToday)
      .map((field) => [id, field] as const),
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
  return eachShown(drafts, (id, draft) =>
    withDetailsHeld(draft, todays.get(id) ?? {}),
  );
}

// The column any of its fields is for, its value's, its day's, or its coming value's or day's, or
// null for any other field.
export const columnOfField = (field: string): string | null =>
  fieldOfValue(detailOfField(field)) ?? columnOfComing(field);
