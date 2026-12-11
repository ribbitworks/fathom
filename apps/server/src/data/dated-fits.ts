// SPDX-License-Identifier: Apache-2.0

// What a People column that changes over time holds, on any day, that a change to the column must
// fit: who has a value today, who has several on a day, and whether it holds choices. Part of the
// data access layer.

import { columnRowInForceOn, datedValues, type Reader } from "@fathom/db";
import type { Transaction } from "./changes.ts";
import { and, count, countDistinct, eq, gt, isNotNull, sql } from "drizzle-orm";
import { heldColumns } from "./dated-values.ts";

const holdsValue = sql`num_nonnulls(${sql.join(Object.values(heldColumns), sql`, `)}) > 0`;

// How many people have a value in the column on the day given.
export async function peopleHolding(
  reader: Reader,
  fieldId: string,
  day: string,
): Promise<number> {
  const [found] = await reader
    .select({ total: countDistinct(datedValues.personId) })
    .from(datedValues)
    .where(
      and(
        eq(datedValues.fieldId, fieldId),
        columnRowInForceOn(day),
        holdsValue,
      ),
    );
  return Number(found?.total);
}

// How many people have several choices or records in the column on some day.
export async function peopleWithSeveral(
  reader: Reader,
  fieldId: string,
): Promise<number> {
  const days = reader
    .select({ personId: datedValues.personId })
    .from(datedValues)
    .where(eq(datedValues.fieldId, fieldId))
    .groupBy(datedValues.personId, datedValues.fromDate)
    .having(gt(count(), 1))
    .as("days");
  const [found] = await reader
    .select({ total: countDistinct(days.personId) })
    .from(days);
  return Number(found?.total);
}

// Whether the column holds a choice from its list on any day.
export async function holdsChoices(
  reader: Reader,
  fieldId: string,
): Promise<boolean> {
  const [found] = await reader
    .select({ id: datedValues.id })
    .from(datedValues)
    .where(
      and(eq(datedValues.fieldId, fieldId), isNotNull(datedValues.choiceId)),
    )
    .limit(1);
  return found !== undefined;
}

// The people with a value in the column on any day.
export const datedHolders = async (
  reader: Pick<Transaction, "selectDistinct">,
  fieldId: string,
): Promise<string[]> =>
  (
    await reader
      .selectDistinct({ personId: datedValues.personId })
      .from(datedValues)
      .where(eq(datedValues.fieldId, fieldId))
  ).map(({ personId }) => personId);
