// SPDX-License-Identifier: Apache-2.0

// Each person's coming Position and Has reports, the first planned for a later day, live and as a
// draft planning one makes them, for readers who see planned values. Part of the data access layer.

import { datedValues, valueField } from "@fathom/db";
import { and, eq, gt } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import type { Draft, Recorded } from "./draft-records.ts";

// A dated detail's value from a later day: a Position's choice, or whether someone has reports. A
// column's rows give only their day, which a draft of the column on a day before gives way to.
interface PlannedRow {
  fromDate: string;
  value: string | boolean | null;
}

// Each dated detail, its day field, and the fields its coming value is sent in.
const dated = [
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
] as const;

type Detail = (typeof dated)[number];

// The fields the coming values are sent in, which a reader is sent only on today.
export const comingValueFields = dated.flatMap(({ coming, comingFrom }) => [
  coming,
  comingFrom,
]);

// Every person's dated details kept from a later day, earliest first, by person and detail, a column
// by its value field.
export async function readPlannedValues(
  reader: Pick<Transaction, "select">,
  today: string,
  personId?: string,
): Promise<Map<string, Map<string, PlannedRow[]>>> {
  const rows = await reader
    .select({
      personId: datedValues.personId,
      builtIn: datedValues.builtIn,
      fieldId: datedValues.fieldId,
      fromDate: datedValues.fromDate,
      choiceId: datedValues.choiceId,
      flag: datedValues.flag,
    })
    .from(datedValues)
    .where(
      and(
        gt(datedValues.fromDate, today),
        personId === undefined ? undefined : eq(datedValues.personId, personId),
      ),
    )
    .orderBy(datedValues.fromDate);
  const planned = new Map<string, Map<string, PlannedRow[]>>();
  for (const { personId, builtIn, fieldId, fromDate, choiceId, flag } of rows) {
    const own = planned.get(personId) ?? new Map<string, PlannedRow[]>();
    const detail = builtIn ?? valueField(String(fieldId));
    own.set(detail, [
      ...(own.get(detail) ?? []),
      {
        // Rows from a later day always have a day.
        fromDate: fromDate as string,
        value: builtIn === null ? null : (choiceId ?? flag),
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
  return rows.find(({ value }) => value !== now);
}

const comingFields = (detail: Detail, row: PlannedRow | undefined) =>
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
    ...dated.map((detail) =>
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
  for (const detail of dated) {
    const day = fields[detail.dayField];
    if (typeof day !== "string" || day <= today) continue;
    // A draft keeps only what differs from today, so a plan of today's value holds none of its own.
    const value = (fields[detail.builtIn] ?? person[detail.builtIn]) as
      string | boolean;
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
      draftedComing?.value === live?.value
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

// A drafted change of a dated detail put back as it is live today when it plans the value already in
// force the day before, with no row on its day to take back, so choosing that value again on a plan's
// day withdraws the drafted plan rather than leaving a change that does nothing.
export function withoutSameValues(
  after: Recorded,
  live: Recorded,
  planned: ReadonlyMap<string, PlannedRow[]> | undefined,
  today: string,
): Recorded {
  let shown = after;
  for (const detail of dated) {
    const day = shown[detail.dayField];
    if (typeof day !== "string" || day <= today) continue;
    const rows = planned?.get(detail.builtIn) ?? [];
    if (rows.some(({ fromDate }) => fromDate === day)) continue;
    const before =
      rows.filter(({ fromDate }) => fromDate < day).at(-1)?.value ??
      live[detail.builtIn];
    // The record drafted always holds the detail, the live one's when the draft doesn't change it.
    if (shown[detail.builtIn] !== before) continue;
    shown = Object.fromEntries(
      Object.entries({
        ...shown,
        [detail.builtIn]: live[detail.builtIn],
      }).filter(([field]) => field !== detail.dayField),
    );
  }
  return shown;
}
