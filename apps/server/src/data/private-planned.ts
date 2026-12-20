// SPDX-License-Identifier: Apache-2.0

// A person's values approved for the later day a private change plans its own from, since it began,
// as submitting compares the change with them, so a plan for that same day is never replaced unasked.
// Part of the data access layer.

import { changes, changeSets, fieldOfValue } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import { readPlannedValues } from "./coming-values.ts";
import { datedDayFieldsIn } from "./dated-changes.ts";
import { datedDayFields, valueDayField } from "./dated-fields.ts";
import type { Recorded } from "./draft-records.ts";
import type { Row } from "./private-versions.ts";
import { readLines } from "./reporting.ts";

// A value approved from a later day: its field, the field its day is kept in, the day, the value,
// and each time an approval gave that day.
export interface Planned {
  field: string;
  dayField: string;
  fromDate: string;
  value: unknown;
  approvedAt: readonly Date[];
}

const managerDay = "managerFrom";

// The days a private change plans its own values from, past today.
const laterDaysIn = (row: Row, today: string): string[] =>
  [
    ...datedDayFieldsIn(row.fields).map(([, dayField]) => dayField),
    managerDay,
  ].flatMap((dayField) => {
    const day = new Map(Object.entries(row.fields)).get(dayField);
    return typeof day === "string" && day > today ? [day] : [];
  });

// The field a planned value's day is kept in: a built-in detail's own, or else its column's, since
// only those two kinds are planned.
const dayFieldOf = (field: string): string =>
  datedDayFields.find(([detail]) => detail === field)?.[1] ??
  valueDayField(String(fieldOfValue(field)));

// A person as live, with each value approved for exactly a later day the private change plans its
// own value of it from, and that day, since the change began. A plan from another day leaves the
// change's own day free, and one there before the change began was what it started from.
export function liveOnOwnDays(
  live: Recorded | undefined,
  row: Row,
  planned: readonly Planned[],
): Recorded | undefined {
  if (live === undefined) return live;
  const fields = new Map(Object.entries(row.fields));
  const onDay = planned.filter(
    ({ dayField, fromDate, approvedAt }) =>
      fields.get(dayField) === fromDate &&
      approvedAt.some((at) => at > row.since),
  );
  return onDay.length === 0
    ? live
    : {
        ...live,
        ...Object.fromEntries(
          onDay.flatMap(({ field, dayField, fromDate, value }) => [
            [field, value],
            [dayField, fromDate],
          ]),
        ),
      };
}

// The values approved from a later day of each person a private change given plans a value of from
// a later day, by person: their managers, and the values that change over time.
export async function readPlansFor(
  transaction: Transaction,
  rows: readonly Row[],
  today: string,
): Promise<Map<string, Planned[]>> {
  const ids = [
    ...new Set(
      rows
        .filter(
          (row) =>
            row.recordType === "person" && laterDaysIn(row, today).length > 0,
        )
        .map(({ recordId }) => recordId),
    ),
  ];
  const found = new Map<string, Planned[]>();
  if (ids.length === 0) return found;
  const lines = await readLines(transaction, ids);
  const approved = await readDaysApproved(transaction, ids);
  const approvedAt = (id: string, dayField: string, fromDate: string) =>
    approved
      .filter(
        (one) =>
          one.recordId === id &&
          one.field === dayField &&
          one.newValue === fromDate,
      )
      .map(({ madeAt }) => madeAt);
  for (const id of ids) {
    const managers = (lines.get(id) ?? []).flatMap(
      ({ managerId, fromDate }): Planned[] =>
        fromDate > today
          ? [
              {
                field: "managerId",
                dayField: managerDay,
                fromDate,
                value: managerId,
                approvedAt: approvedAt(id, managerDay, fromDate),
              },
            ]
          : [],
    );
    const values = [
      ...((await readPlannedValues(transaction, today, id)).get(id) ?? []),
    ].flatMap(([field, planned]) =>
      planned.map(({ fromDate, value }) => ({
        field,
        dayField: dayFieldOf(field),
        fromDate,
        value,
        approvedAt: approvedAt(id, dayFieldOf(field), fromDate),
      })),
    );
    found.set(id, [...managers, ...values]);
  }
  return found;
}

// The days approvals gave the people's values, as the change history records them.
const readDaysApproved = (transaction: Transaction, ids: readonly string[]) =>
  transaction
    .select({
      recordId: changes.recordId,
      field: changes.field,
      newValue: changes.newValue,
      madeAt: changeSets.madeAt,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        eq(changeSets.kind, "approval"),
        eq(changes.recordType, "person"),
        inArray(changes.recordId, [...ids]),
      ),
    );
