// SPDX-License-Identifier: Apache-2.0

// Keeping a person's details that change over time from the day each takes effect. Part of the data
// access layer.

import {
  type DatedBuiltIn,
  datedBuiltIns,
  type DatedDetails,
  datedRows,
  datedValues,
  inChunks,
} from "@fathom/db";
import { and, eq, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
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

// Drops each of the people's details kept from a later day that only repeats the one before it, as
// taking a plan back by setting the value in force the day before leaves.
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
      fromDate: datedValues.fromDate,
      choiceId: datedValues.choiceId,
      flag: datedValues.flag,
    })
    .from(datedValues)
    .where(
      and(
        inArray(datedValues.personId, [...personIds]),
        isNotNull(datedValues.builtIn),
      ),
    )
    .orderBy(
      datedValues.personId,
      datedValues.builtIn,
      sql`coalesce(${datedValues.fromDate}, '-infinity'::date)`,
    );
  const repeats = rows.filter((row, place) => {
    const before = rows[place - 1];
    return (
      row.fromDate !== null &&
      row.fromDate > today &&
      before?.personId === row.personId &&
      before.builtIn === row.builtIn &&
      before.choiceId === row.choiceId &&
      before.flag === row.flag
    );
  });
  for (const { personId, builtIn, fromDate } of repeats) {
    await transaction
      .delete(datedValues)
      .where(
        and(
          eq(datedValues.personId, personId),
          eq(datedValues.builtIn, String(builtIn)),
          eq(datedValues.fromDate, String(fromDate)),
        ),
      );
  }
}

// The day each of a person's dated details in force today took effect from, by detail, null for a
// first value, which holds from the start.
export async function currentDays(
  reader: Pick<Transaction, "select">,
  personId: string,
  today: string,
): Promise<Map<string, string | null>> {
  const rows = await reader
    .select({ builtIn: datedValues.builtIn, fromDate: datedValues.fromDate })
    .from(datedValues)
    .where(
      and(
        eq(datedValues.personId, personId),
        isNotNull(datedValues.builtIn),
        or(isNull(datedValues.fromDate), lte(datedValues.fromDate, today)),
      ),
    )
    .orderBy(sql`coalesce(${datedValues.fromDate}, '-infinity'::date)`);
  // Built-in rows always name their detail; the latest kept is the one in force.
  return new Map(
    rows.map(({ builtIn, fromDate }) => [String(builtIn), fromDate]),
  );
}
