// SPDX-License-Identifier: Apache-2.0

// Keeping a person's details that change over time from the day each takes effect. Part of the data
// access layer.

import {
  type DatedBuiltIn,
  datedBuiltIns,
  type DatedDetails,
  datedRows,
  datedValues,
  fromDay,
  inChunks,
  managerMarkOn,
  people,
  positionOn,
  valueField,
} from "@fathom/db";
import {
  and,
  eq,
  getTableColumns,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { stableJson, type Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";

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

// The columns of dated_values holding a value.
export const heldColumns = Object.fromEntries(
  Object.entries(getTableColumns(datedValues)).filter(
    ([name]) =>
      !["id", "personId", "builtIn", "fieldId", "fromDate"].includes(name),
  ),
);

// A row's day to sort by, the first, which has none, earliest.
const dayOrder = (day: string | null) => day ?? "";

// Drops each of the people's details and values kept from a later day that only repeat the day
// before, as taking a plan back by setting the value in force the day before leaves. A day of a
// column holding several choices or records repeats the one before when it holds the same ones.
export async function dropRepeatedPlans(
  transaction: Pick<Transaction, "select" | "delete">,
  personIds: readonly string[],
  today: string,
): Promise<void> {
  if (personIds.length === 0) return;
  const rows = await transaction
    .select({
      personId: datedValues.personId,
      builtIn: datedValues.builtIn,
      fieldId: datedValues.fieldId,
      fromDate: datedValues.fromDate,
      ...heldColumns,
    })
    .from(datedValues)
    .where(inArray(datedValues.personId, [...personIds]));
  // Each person's detail or column's days, each with what it holds.
  const days = new Map<string, Map<string | null, string[]>>();
  for (const { personId, builtIn, fieldId, fromDate, ...value } of rows) {
    // Each row names a built-in detail or a column.
    const key = `${personId} ${builtIn ?? String(fieldId)}`;
    const byDay = days.get(key) ?? new Map<string | null, string[]>();
    byDay.set(fromDate, [...(byDay.get(fromDate) ?? []), stableJson(value)]);
    days.set(key, byDay);
  }
  for (const [key, byDay] of days) {
    const [personId = "", column = ""] = key.split(" ");
    const ordered = [...byDay].sort(([first], [second]) =>
      dayOrder(first).localeCompare(dayOrder(second)),
    );
    for (const [place, [fromDate, held]] of ordered.entries()) {
      const before = ordered[place - 1]?.[1];
      if (
        fromDate === null ||
        fromDate <= today ||
        before === undefined ||
        stableJson([...held].sort()) !== stableJson([...before].sort())
      ) {
        continue;
      }
      await transaction
        .delete(datedValues)
        .where(
          and(
            eq(datedValues.personId, personId),
            or(
              eq(datedValues.builtIn, column),
              sql`${datedValues.fieldId}::text = ${column}`,
            ),
            eq(datedValues.fromDate, fromDate),
          ),
        );
    }
  }
}

// The day each of the people's dated details and values in force today took effect from, by person,
// then by detail or value field, null for a first value, which holds from the start.
export async function currentDaysOf(
  reader: Pick<Transaction, "select">,
  personIds: readonly string[],
  today: string,
): Promise<Map<string, Map<string, string | null>>> {
  const days = new Map<string, Map<string, string | null>>();
  for (const chunk of inChunks([...personIds])) {
    const rows = await reader
      .select({
        personId: datedValues.personId,
        builtIn: datedValues.builtIn,
        fieldId: datedValues.fieldId,
        fromDate: datedValues.fromDate,
      })
      .from(datedValues)
      .where(
        and(
          inArray(datedValues.personId, chunk),
          or(isNull(datedValues.fromDate), lte(datedValues.fromDate, today)),
        ),
      )
      .orderBy(fromDay(datedValues.fromDate));
    for (const { personId, builtIn, fieldId, fromDate } of rows) {
      const own = days.get(personId) ?? new Map<string, string | null>();
      // Each row names a built-in detail or a column; the latest kept is the one in force.
      own.set(builtIn ?? valueField(String(fieldId)), fromDate);
      days.set(personId, own);
    }
  }
  return days;
}

// Each of the people's dated details in force today, by person.
export async function todaysDetails(
  reader: Pick<Transaction, "select">,
  personIds: readonly string[],
  today: string,
): Promise<Map<string, Recorded>> {
  const found = new Map<string, Recorded>();
  for (const chunk of inChunks([...personIds])) {
    const rows = await reader
      .select({
        id: people.id,
        positionId: positionOn(people.id, today),
        isManager: managerMarkOn(people.id, today),
      })
      .from(people)
      .where(inArray(people.id, chunk));
    for (const { id, ...details } of rows) found.set(id, details);
  }
  return found;
}
