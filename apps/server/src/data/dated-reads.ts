// SPDX-License-Identifier: Apache-2.0

// Reading people's values in columns that change over time from dated_values: as they stand on a
// day, and as planned for later days. Part of the data access layer.

import {
  columnRowInForceOn,
  datedValues,
  fields,
  listItems,
  type Reader,
} from "@fathom/db";
import { linkedTableSchema } from "@fathom/shared";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  type SQL,
  sql,
} from "drizzle-orm";
import { type LinkedRecords, linkedValueColumn } from "./column-types.ts";
import { heldOnce, singleValue } from "./held-values.ts";
import type { FieldValue } from "./values.ts";

// The link a dated row holds, from whichever of its link columns holds it.
const linkedId = sql<string | null>`coalesce(${sql.join(
  linkedTableSchema.options.map(
    (table) => datedValues[linkedValueColumn(table)],
  ),
  sql`, `,
)})`;

// The rows of added columns' dated values found, with what each column holds, choices in their
// list's order and linked records in the order of their identifiers.
const selectRows = (reader: Reader, where: SQL | undefined) =>
  reader
    .select({
      recordId: datedValues.personId,
      fieldId: datedValues.fieldId,
      fromDate: datedValues.fromDate,
      type: fields.type,
      linkedTable: fields.linkedTable,
      choiceId: datedValues.choiceId,
      linkedId,
      linkAddress: datedValues.linkAddress,
      linkText: datedValues.linkText,
      note: sql<string | null>`null`,
      number: datedValues.number,
      flag: datedValues.flag,
      text: datedValues.text,
      date: datedValues.date,
      durationAmount: datedValues.durationAmount,
      durationUnit: datedValues.durationUnit,
    })
    .from(datedValues)
    .innerJoin(fields, eq(fields.id, datedValues.fieldId))
    .leftJoin(listItems, eq(listItems.id, datedValues.choiceId))
    .where(and(isNotNull(datedValues.fieldId), where))
    .orderBy(asc(listItems.position), asc(listItems.id), asc(linkedId));

type DatedRow = Awaited<ReturnType<typeof selectRows>>[number];

// Each person's value in each column, from rows of one day for each person and column. A day's row
// holding nothing gives no value.
function valuesOf(
  rows: readonly DatedRow[],
): Map<string, Map<string, FieldValue>> {
  const found = new Map<string, Map<string, FieldValue>>();
  const set = (recordId: string, fieldId: string, value: FieldValue) => {
    const byField = found.get(recordId) ?? new Map<string, FieldValue>();
    byField.set(fieldId, value);
    found.set(recordId, byField);
  };
  for (const row of rows) {
    const { recordId, choiceId, linkedId: id, linkedTable } = row;
    // Rows of added columns always name their column.
    const fieldId = String(row.fieldId);
    const held = found.get(recordId)?.get(fieldId);
    if (choiceId !== null) {
      set(recordId, fieldId, [...(Array.isArray(held) ? held : []), choiceId]);
    } else if (id !== null) {
      const table = linkedTableSchema.parse(linkedTable);
      const links = (held ?? {}) as LinkedRecords;
      // The table is always one of the fixed linked tables.
      // eslint-disable-next-line security/detect-object-injection
      const linked = links[table] ?? [];
      set(recordId, fieldId, { ...links, [table]: [...linked, id] });
    } else if (heldOnce(row)) {
      set(recordId, fieldId, singleValue(row));
    }
  }
  return found;
}

// Each person's values in the columns given, as they stand on a day: the rows of the latest day on
// or before it, or the first, of each person and column.
export async function readDatedValues(
  reader: Reader,
  personIds: readonly string[],
  fieldIds: readonly string[],
  day: string,
): Promise<Map<string, Map<string, FieldValue>>> {
  return valuesOf(
    await selectRows(
      reader,
      and(
        inArray(datedValues.personId, [...personIds]),
        inArray(datedValues.fieldId, [...fieldIds]),
        columnRowInForceOn(day),
      ),
    ),
  );
}

// A value from a day, or from the start with none, or null for one emptying the column then.
export interface DatedValue {
  fromDate: string | null;
  value: FieldValue | null;
}

// A value planned for a later day.
export interface PlannedValue extends DatedValue {
  fromDate: string;
}

// A value's day, the earliest for one with none, read in one place so the order a sort compares two
// values in never decides what is covered.
const dayOf = ({ fromDate }: DatedValue) => fromDate ?? "";
const byDay = (first: DatedValue, second: DatedValue) =>
  dayOf(first).localeCompare(dayOf(second));

// The values of columns that change over time in the rows found, earliest first, by person and
// column.
async function readHistories(
  reader: Reader,
  where: SQL | undefined,
): Promise<Map<string, Map<string, DatedValue[]>>> {
  const days = new Map<string, DatedRow[]>();
  for (const row of await selectRows(reader, where)) {
    const key = `${row.recordId} ${String(row.fieldId)} ${String(row.fromDate)}`;
    days.set(key, [...(days.get(key) ?? []), row]);
  }
  const histories = new Map<string, Map<string, DatedValue[]>>();
  for (const dayRows of days.values()) {
    // Each day is kept with the row that found it.
    const { recordId, fieldId, fromDate } = dayRows[0] as DatedRow;
    // Rows of added columns always name their column.
    const column = String(fieldId);
    const value = valuesOf(dayRows).get(recordId)?.get(column) ?? null;
    const own = histories.get(recordId) ?? new Map<string, DatedValue[]>();
    own.set(
      column,
      [...(own.get(column) ?? []), { fromDate, value }].sort(byDay),
    );
    histories.set(recordId, own);
  }
  return histories;
}

// Every person's values, or those of the people given, in columns that change over time planned for
// a later day, earliest first, by person and column.
export const readPlannedColumnValues = (
  reader: Reader,
  today: string,
  personIds?: readonly string[],
): Promise<Map<string, Map<string, PlannedValue[]>>> =>
  // Rows from a later day always have one.
  readHistories(
    reader,
    and(
      gt(datedValues.fromDate, today),
      personIds === undefined
        ? undefined
        : inArray(datedValues.personId, [...personIds]),
    ),
  ) as Promise<Map<string, Map<string, PlannedValue[]>>>;

// The people's values in the columns given that change over time, from the start, earliest first,
// by person and column.
export const readColumnHistories = (
  reader: Reader,
  personIds: readonly string[],
  fieldIds: readonly string[],
): Promise<Map<string, Map<string, DatedValue[]>>> =>
  personIds.length === 0 || fieldIds.length === 0
    ? Promise.resolve(new Map<string, Map<string, DatedValue[]>>())
    : readHistories(
        reader,
        and(
          inArray(datedValues.personId, [...personIds]),
          inArray(datedValues.fieldId, [...fieldIds]),
        ),
      );
