// SPDX-License-Identifier: Apache-2.0

// Keeping people's values in columns that change over time, each from the day it takes effect, in
// dated_values, as Position is kept. Part of the data access layer.

import { datedValues, fields, inChunks, type Reader } from "@fathom/db";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import { typeHolding } from "./column-types.ts";

// A person's value in a column, as the change history records it.
export interface ColumnValueKept {
  personId: string;
  fieldId: string;
  value: unknown;
}

// The columns among those given that change over time.
export async function readDatedColumnIds(
  reader: Reader,
  fieldIds: Iterable<string>,
): Promise<Set<string>> {
  const asked = [...new Set(fieldIds)];
  if (asked.length === 0) return new Set();
  const rows = await reader
    .select({ id: fields.id })
    .from(fields)
    .where(and(inArray(fields.id, asked), eq(fields.dated, true)));
  return new Set(rows.map(({ id }) => id));
}

// The rows keeping a person's value in a column from a day, or from the start: one for each choice
// or linked record, or one holding the value. From a day, a value holding nothing is a row holding
// nothing, which empties the column from then; from the start, it is no row at all.
export function datedValueRows(
  { personId, fieldId, value }: ColumnValueKept,
  from: string | null,
): (typeof datedValues.$inferInsert)[] {
  const rows = (typeHolding(value)?.rows(value) ?? []).map((held) => ({
    ...held,
    personId,
    fieldId,
    fromDate: from,
  }));
  return rows.length === 0 && from !== null
    ? [{ personId, fieldId, fromDate: from }]
    : rows;
}

// Keeps each person's value in a column from the day given, or from the start, in place of any
// value of the same column kept from that same day.
export async function keepDatedValues(
  transaction: Pick<Transaction, "delete" | "insert">,
  kept: readonly ColumnValueKept[],
  from: string | null,
): Promise<void> {
  for (const chunk of inChunks([...kept])) {
    await transaction
      .delete(datedValues)
      .where(
        and(
          or(
            ...chunk.map(({ personId, fieldId }) =>
              and(
                eq(datedValues.personId, personId),
                eq(datedValues.fieldId, fieldId),
              ),
            ),
          ),
          from === null
            ? isNull(datedValues.fromDate)
            : eq(datedValues.fromDate, from),
        ),
      );
    const rows = chunk.flatMap((value) => datedValueRows(value, from));
    for (const rowsChunk of inChunks(rows)) {
      await transaction.insert(datedValues).values(rowsChunk);
    }
  }
}
