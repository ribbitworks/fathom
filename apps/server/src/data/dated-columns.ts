// SPDX-License-Identifier: Apache-2.0

// The values of People's columns that change over time, kept in dated values from a day, read as
// the values of other columns are. Part of the data access layer.

import {
  type Database,
  datedValues,
  fields,
  inChunks,
  listItems,
  type Reader,
} from "@fathom/db";
import { durationUnitSchema, type LinkedTable } from "@fathom/shared";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import { linkedValueColumns } from "./column-types.ts";
import {
  type FieldRow,
  type FieldValue,
  readValues,
  valueRows,
} from "./values.ts";

type DatedRow = typeof datedValues.$inferSelect;

// A column's value from the rows in force for one person: a choice column's choices in their
// list's order, a record column's links in the order they're saved in, or the one value any other
// holds. Rows holding nothing empty the column from their day.
function valueOf(
  { type, linkedTable }: Pick<FieldRow, "type" | "linkedTable">,
  rows: readonly DatedRow[],
): FieldValue | undefined {
  if (type === "choice") {
    const chosen = rows.flatMap(({ choiceId }) => choiceId ?? []);
    return chosen.length === 0 ? undefined : chosen;
  }
  if (type === "record") {
    const table = linkedTable as LinkedTable;
    // The table is one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    const key = linkedValueColumns[table];
    // eslint-disable-next-line security/detect-object-injection
    const ids = rows.flatMap((row) => row[key] ?? []).sort();
    return ids.length === 0 ? undefined : { [table]: ids };
  }
  const [row] = rows;
  if (row === undefined) return undefined;
  if (row.linkAddress !== null) {
    return { address: row.linkAddress, text: row.linkText ?? "" };
  }
  if (row.number !== null) {
    return type === "effort" ? { hours: row.number } : row.number;
  }
  if (row.flag === true) return true;
  if (row.text !== null) return { text: row.text };
  if (row.date !== null) return { date: row.date };
  if (row.durationAmount !== null) {
    return {
      amount: row.durationAmount,
      unit: durationUnitSchema.parse(row.durationUnit),
    };
  }
  return undefined;
}

const earlier = alias(datedValues, "earlier");

const fromDay = (fromDate: AnyPgColumn) =>
  sql`coalesce(${fromDate}, '-infinity'::date)`;

// Each person's values on a day in the columns given, which change over time, by person and column:
// for each column, the rows of the latest day on or before it, the first counting as the earliest.
export async function readDatedValues(
  reader: Reader,
  personIds: readonly string[],
  columns: readonly Pick<FieldRow, "id" | "type" | "linkedTable">[],
  day: string,
): Promise<Map<string, Map<string, FieldValue>>> {
  const values = new Map<string, Map<string, FieldValue>>();
  if (personIds.length === 0 || columns.length === 0) return values;
  const rows = await reader
    .select({ row: datedValues })
    .from(datedValues)
    .leftJoin(listItems, eq(listItems.id, datedValues.choiceId))
    .where(
      and(
        inArray(datedValues.personId, [...personIds]),
        inArray(
          datedValues.fieldId,
          columns.map(({ id }) => id),
        ),
        sql`${fromDay(datedValues.fromDate)} = (SELECT max(${fromDay(earlier.fromDate)}) FROM ${earlier} WHERE ${earlier.personId} = ${datedValues.personId} AND ${earlier.fieldId} = ${datedValues.fieldId} AND ${fromDay(earlier.fromDate)} <= ${day})`,
      ),
    )
    .orderBy(asc(listItems.position), asc(listItems.id));
  const held = new Map<string, DatedRow[]>();
  for (const { row } of rows) {
    const key = `${row.personId} ${String(row.fieldId)}`;
    held.set(key, [...(held.get(key) ?? []), row]);
  }
  for (const personId of personIds) {
    for (const column of columns) {
      const value = valueOf(
        column,
        held.get(`${personId} ${column.id}`) ?? [],
      );
      if (value === undefined) continue;
      const byColumn = values.get(personId) ?? new Map<string, FieldValue>();
      byColumn.set(column.id, value);
      values.set(personId, byColumn);
    }
  }
  return values;
}

// People's values in the columns given, by person and column, as they are on a day: a column that
// changes over time from its dated values, any other from its only value.
export async function readPersonValues(
  reader: Reader,
  personIds: readonly string[],
  columns: readonly Pick<FieldRow, "id" | "type" | "linkedTable" | "dated">[],
  day: string,
): Promise<Map<string, Map<string, FieldValue>>> {
  const values = await readValues(
    reader,
    personIds,
    columns.filter(({ dated }) => !dated).map(({ id }) => id),
    "person",
  );
  const dated = columns.filter(({ dated }) => dated);
  for (const [personId, byColumn] of await readDatedValues(
    reader,
    personIds,
    dated,
    day,
  )) {
    values.set(
      personId,
      new Map([...(values.get(personId) ?? []), ...byColumn]),
    );
  }
  return values;
}

// A person's value for a column that changes over time, to keep from a day.
export interface DatedValue {
  personId: string;
  fieldId: string;
  value: unknown;
}

// Keeps each value given from the day given, or from the start, in place of the same column's kept
// from that same day. A value holding nothing is kept as a row holding nothing, which empties the
// column from its day.
export async function keepDatedValues(
  transaction: Pick<Database, "delete" | "insert">,
  wanted: readonly DatedValue[],
  from: string | null,
): Promise<void> {
  for (const chunk of inChunks(wanted)) {
    await transaction
      .delete(datedValues)
      .where(
        or(
          ...chunk.map(({ personId, fieldId }) =>
            and(
              eq(datedValues.personId, personId),
              eq(datedValues.fieldId, fieldId),
              from === null
                ? isNull(datedValues.fromDate)
                : eq(datedValues.fromDate, from),
            ),
          ),
        ),
      );
    const rows = chunk.flatMap(({ personId, fieldId, value }) => {
      const held = valueRows(personId, fieldId, value, "person");
      return (held.length === 0 ? [{ personId, fieldId }] : held).map(
        (row) => ({ ...row, personId, fieldId, fromDate: from }),
      );
    });
    await transaction.insert(datedValues).values(rows);
  }
}

// The columns that change over time.
export async function readDatedColumns(
  reader: Pick<Database, "select">,
): Promise<Set<string>> {
  const rows = await reader
    .select({ id: fields.id })
    .from(fields)
    .where(eq(fields.dated, true));
  return new Set(rows.map(({ id }) => id));
}
