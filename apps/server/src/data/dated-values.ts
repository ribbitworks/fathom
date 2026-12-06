// SPDX-License-Identifier: Apache-2.0

// Keeping a person's details that change over time from the day each takes effect. Part of the data
// access layer.

import {
  type DatedBuiltIn,
  datedBuiltIns,
  type DatedDetails,
  datedRows,
  datedValues,
  fieldOfValue,
  inChunks,
  valueField,
} from "@fathom/db";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Transaction } from "./changes.ts";

// Keeps each person's details given from the day given, or from the start, in place of any of the
// same detail kept from that same day.
export async function keepDatedDetails(
  transaction: Pick<Transaction, "delete" | "insert">,
  wanted: readonly DatedDetails[],
  from: string | null,
): Promise<void> {
  const rows = wanted.flatMap((details) => datedRows(details, from));
  for (const chunk of inChunks(rows)) {
    for (const builtIn of Object.keys(datedBuiltIns) as DatedBuiltIn[]) {
      const ids = chunk
        .filter((row) => row.builtIn === builtIn)
        .map(({ personId }) => personId);
      if (ids.length === 0) continue;
      await transaction
        .delete(datedValues)
        .where(
          and(
            inArray(datedValues.personId, ids),
            eq(datedValues.builtIn, builtIn),
            from === null
              ? isNull(datedValues.fromDate)
              : eq(datedValues.fromDate, from),
          ),
        );
    }
    await transaction.insert(datedValues).values(chunk);
  }
}

// The detail a dated row keeps: a built-in detail's name, or an added column's value field.
const keyOf = (row: { builtIn: string | null; fieldId: string | null }) =>
  row.builtIn ?? valueField(String(row.fieldId));

const valueColumnsOf = ({
  id: _id,
  personId: _personId,
  builtIn: _builtIn,
  fieldId: _fieldId,
  fromDate: _fromDate,
  ...held
}: typeof datedValues.$inferSelect) => held;

// Drops each of the people's details kept from a later day that only repeats the one before it, as
// taking a plan back by setting the value in force the day before leaves.
export async function dropRepeatedPlans(
  transaction: Pick<Transaction, "select" | "delete">,
  personIds: readonly string[],
  today: string,
): Promise<void> {
  if (personIds.length === 0) return;
  const rows = await transaction
    .select()
    .from(datedValues)
    .where(inArray(datedValues.personId, [...personIds]))
    .orderBy(
      datedValues.personId,
      datedValues.builtIn,
      datedValues.fieldId,
      sql`coalesce(${datedValues.fromDate}, '-infinity'::date)`,
      datedValues.id,
    );
  // Each person's detail on each day, with the rows it holds, in order of day.
  const kept: {
    personId: string;
    key: string;
    fromDate: string | null;
    held: string[];
  }[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    const held = JSON.stringify(valueColumnsOf(row));
    const last = kept.at(-1);
    if (
      last?.personId === row.personId &&
      last.key === key &&
      last.fromDate === row.fromDate
    ) {
      last.held.push(held);
    } else {
      kept.push({ personId: row.personId, key, fromDate: row.fromDate, held: [held] });
    }
  }
  const holds = (day: (typeof kept)[number]) => [...day.held].sort().join("\n");
  const repeats = kept.filter((day, place) => {
    const before = kept[place - 1];
    return (
      day.fromDate !== null &&
      day.fromDate > today &&
      before?.personId === day.personId &&
      before.key === day.key &&
      holds(before) === holds(day)
    );
  });
  for (const { personId, key, fromDate } of repeats) {
    const fieldId = fieldOfValue(key);
    await transaction
      .delete(datedValues)
      .where(
        and(
          eq(datedValues.personId, personId),
          fieldId === null
            ? eq(datedValues.builtIn, key)
            : eq(datedValues.fieldId, fieldId),
          eq(datedValues.fromDate, String(fromDate)),
        ),
      );
  }
}

// The day each of a person's dated details in force today took effect from, by detail (an added
// column by its value field), null for a first value, which holds from the start.
export async function currentDays(
  reader: Pick<Transaction, "select">,
  personId: string,
  today: string,
): Promise<Map<string, string | null>> {
  const rows = await reader
    .select({
      builtIn: datedValues.builtIn,
      fieldId: datedValues.fieldId,
      fromDate: datedValues.fromDate,
    })
    .from(datedValues)
    .where(
      and(
        eq(datedValues.personId, personId),
        or(isNull(datedValues.fromDate), lte(datedValues.fromDate, today)),
      ),
    )
    .orderBy(sql`coalesce(${datedValues.fromDate}, '-infinity'::date)`);
  // The latest kept is the one in force.
  return new Map(rows.map((row) => [keyOf(row), row.fromDate]));
}
