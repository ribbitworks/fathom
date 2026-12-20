// SPDX-License-Identifier: Apache-2.0

// Each person's coming Position, Has reports and values in columns that change over time, the first
// planned for a later day, live and as a draft planning one makes them, for readers who see planned
// values. Part of the data access layer.

import { datedValues, fieldOfValue, valueField } from "@fathom/db";
import {
  columnOfComing,
  comingDayField,
  comingValueField,
} from "@fathom/shared";
import { and, gt, inArray, isNotNull } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import { datedDayFieldsIn } from "./dated-changes.ts";
import { valueDayField } from "./dated-fields.ts";
import { readPlannedColumnValues } from "./dated-reads.ts";
import { type Draft, type Recorded, same } from "./draft-records.ts";
import { shownValuesOf } from "./person-fields.ts";

// A dated detail's or value's value from a later day: a Position's choice, whether someone has
// reports, or a column's value, null for one emptying it.
interface PlannedRow {
  fromDate: string;
  value: unknown;
}

// A detail or column that changes over time: its field, its day field, and the fields its coming
// value is sent in.
interface Dated {
  builtIn: string;
  dayField: string;
  coming: string;
  comingFrom: string;
}

const columnDated = (fieldId: string): Dated => ({
  builtIn: valueField(fieldId),
  dayField: valueDayField(fieldId),
  coming: comingValueField(fieldId),
  comingFrom: comingDayField(fieldId),
});

// The built-in details, and the columns of the fields given that change over time.
const datedOf = (fields: Iterable<string>): Dated[] => [
  ...dated,
  ...[...new Set(fields)].flatMap((field) => {
    const fieldId = fieldOfValue(field);
    return fieldId === null ? [] : [columnDated(fieldId)];
  }),
];

// Each dated detail, its day field, and the fields its coming value is sent in.
const dated: readonly Dated[] = [
  {
    builtIn: "positionId",
    dayField: "positionFrom",
    coming: "comingPositionId",
    comingFrom: "comingPositionFrom",
  },
  {
    builtIn: "isManager",
    dayField: "isManagerFrom",
    coming: "comingIsManager",
    comingFrom: "comingIsManagerFrom",
  },
];

// The fields the built-in details' coming values are sent in, which a reader is sent only on today.
export const comingValueFields = dated.flatMap(({ coming, comingFrom }) => [
  coming,
  comingFrom,
]);

// Every person's dated details and values kept from a later day, or those of the people given,
// earliest first, by person and detail or value field.
export async function readPlannedValues(
  reader: Pick<Transaction, "select">,
  today: string,
  personIds?: readonly string[],
): Promise<Map<string, Map<string, PlannedRow[]>>> {
  const rows = await reader
    .select({
      personId: datedValues.personId,
      builtIn: datedValues.builtIn,
      fromDate: datedValues.fromDate,
      choiceId: datedValues.choiceId,
      flag: datedValues.flag,
    })
    .from(datedValues)
    .where(
      and(
        isNotNull(datedValues.builtIn),
        gt(datedValues.fromDate, today),
        personIds === undefined
          ? undefined
          : inArray(datedValues.personId, [...personIds]),
      ),
    )
    .orderBy(datedValues.fromDate);
  const planned = new Map<string, Map<string, PlannedRow[]>>();
  for (const [id, byColumn] of await readPlannedColumnValues(
    reader,
    today,
    personIds,
  )) {
    planned.set(
      id,
      new Map(
        [...byColumn].map(([fieldId, values]) => [valueField(fieldId), values]),
      ),
    );
  }
  for (const { personId, builtIn, fromDate, choiceId, flag } of rows) {
    const own = planned.get(personId) ?? new Map<string, PlannedRow[]>();
    // Built-in rows from a later day always name their detail and hold its value.
    const detail = builtIn as string;
    own.set(detail, [
      ...(own.get(detail) ?? []),
      {
        fromDate: fromDate as string,
        value: choiceId ?? flag,
      },
    ]);
    planned.set(personId, own);
  }
  return planned;
}

// The first value planned after a value in force that differs from it.
function comingOf(
  now: unknown,
  rows: readonly PlannedRow[],
): PlannedRow | undefined {
  return rows.find(({ value }) => !same(value, now));
}

const comingFields = (detail: Dated, row: PlannedRow | undefined) =>
  row === undefined
    ? {}
    : { [detail.coming]: row.value, [detail.comingFrom]: row.fromDate };

// A person as today shows them to a reader who sees planned values: with each coming value.
export function withComingValues(
  person: Recorded,
  planned: ReadonlyMap<string, PlannedRow[]> | undefined,
): Recorded {
  return Object.assign(
    { ...person },
    ...datedOf(planned?.keys() ?? []).map((detail) =>
      comingFields(
        detail,
        comingOf(person[detail.builtIn], planned?.get(detail.builtIn) ?? []),
      ),
    ),
  ) as Recorded;
}

// A person's draft as today shows it to a reader who sees planned values: a change planned for a
// later day leaves today's value as it is, and changes the coming value instead, the value the
// draft plans where it comes after the first coming one, so its draft is never left out.
export function plannedValuesAsComing(
  draft: Draft,
  person: Recorded,
  planned: ReadonlyMap<string, PlannedRow[]> | undefined,
  today: string,
): Draft {
  if (draft.action !== "changed") return draft;
  let fields = draft.fields;
  for (const detail of datedOf(
    datedDayFieldsIn(draft.fields).map(([field]) => field),
  )) {
    const day = fields[detail.dayField];
    if (typeof day !== "string" || day <= today) continue;
    // A draft keeps only what differs from today, so a plan of today's value holds none of its own.
    const value = fields[detail.builtIn] ?? person[detail.builtIn] ?? null;
    const now = person[detail.builtIn];
    const rows = planned?.get(detail.builtIn) ?? [];
    const drafted = [
      ...rows.filter(({ fromDate }) => fromDate !== day),
      { fromDate: day, value },
    ].sort((a, b) => a.fromDate.localeCompare(b.fromDate));
    const live = comingOf(now, rows);
    const draftedComing = comingOf(now, drafted);
    const coming =
      draftedComing?.fromDate === live?.fromDate &&
      same(draftedComing?.value, live?.value)
        ? { fromDate: day, value }
        : draftedComing;
    fields = Object.fromEntries(
      Object.entries(fields).filter(
        ([field]) => field !== detail.builtIn && field !== detail.dayField,
      ),
    );
    fields = {
      ...fields,
      [detail.coming]: coming?.value ?? null,
      [detail.comingFrom]: coming?.fromDate ?? null,
    };
  }
  return { ...draft, fields };
}

// A person's coming values a reader is sent, from the fields shown them.
export const comingValuesShown = (
  person: Recorded,
  shown: ReadonlySet<string>,
): Recorded =>
  Object.fromEntries(
    comingValueFields.flatMap((field) => {
      // The field is one of the coming values' own.
      // eslint-disable-next-line security/detect-object-injection
      const value = person[field];
      return shown.has(field) && value !== undefined && value !== null
        ? [[field, value]]
        : [];
    }),
  );

// A drafted change of a dated detail put back as it is live today when it gives the value already in
// force the day before, with no row on its day to take back, so choosing that value again on a plan's
// day withdraws the drafted plan rather than leaving a change that does nothing. An earlier day is
// within the value in force today, so choosing that value from it changes nothing either.
export function withoutSameValues(
  after: Recorded,
  live: Recorded,
  planned: ReadonlyMap<string, PlannedRow[]> | undefined,
  today: string,
): Recorded {
  let shown = after;
  for (const detail of datedOf(
    datedDayFieldsIn(after).map(([field]) => field),
  )) {
    const day = shown[detail.dayField];
    if (typeof day !== "string" || day === today) continue;
    const rows = planned?.get(detail.builtIn) ?? [];
    if (rows.some(({ fromDate }) => fromDate === day)) continue;
    const before =
      rows.filter(({ fromDate }) => fromDate < day).at(-1)?.value ??
      live[detail.builtIn];
    // The record drafted always holds the detail, the live one's when the draft doesn't change it.
    if (!same(shown[detail.builtIn], before)) continue;
    shown = Object.fromEntries(
      Object.entries({
        ...shown,
        [detail.builtIn]: live[detail.builtIn],
      }).filter(([field]) => field !== detail.dayField),
    );
  }
  return shown;
}

// A person's coming values in the columns shown, and their days, as People sends them: a day with no
// value is a value emptied from that day.
export function comingColumnValuesShown(
  person: Recorded,
  shows: (columnId: string) => boolean,
): Recorded {
  const values: Recorded = {};
  const days: Record<string, string> = {};
  for (const [field, held] of Object.entries(person)) {
    const columnId = columnOfComing(field);
    if (columnId === null || !shows(columnId)) continue;
    if (field === comingDayField(columnId)) {
      // The column is one named by a field of the person's own.
      // eslint-disable-next-line security/detect-object-injection
      if (typeof held === "string") days[columnId] = held;
    } else if (held !== null && held !== undefined) {
      values[valueField(columnId)] = held;
    }
  }
  return Object.keys(days).length === 0
    ? {}
    : { comingValues: shownValuesOf(values, shows), comingValuesFrom: days };
}
