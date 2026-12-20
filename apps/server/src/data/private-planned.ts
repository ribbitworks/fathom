// SPDX-License-Identifier: Apache-2.0

// A person's values approved for the later day a private change plans its own from, since it began,
// as submitting compares the change with them, so a plan for that same day is never replaced unasked.
// Part of the data access layer.

import { changes, changeSets, fieldOfValue, inChunks } from "@fathom/db";
import { and, eq, gt, inArray } from "drizzle-orm";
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

const laterDaysIn = (row: Row, today: string): [string, string][] =>
  [
    ...datedDayFieldsIn(row.fields).map(([, dayField]) => dayField),
    managerDay,
  ].flatMap((dayField): [string, string][] => {
    const day = new Map(Object.entries(row.fields)).get(dayField);
    return typeof day === "string" && day > today ? [[dayField, day]] : [];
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
  const planning = rows.filter(
    (row) => row.recordType === "person" && laterDaysIn(row, today).length > 0,
  );
  const found = new Map<string, Planned[]>();
  if (planning.length === 0) return found;
  const ids = [...new Set(planning.map(({ recordId }) => recordId))];
  const lines = await readLines(transaction, ids);
  const values = await readPlannedValues(transaction, today, ids);
  const approved = await readDaysApproved(transaction, planning, today);
  const approvedAt = (id: string, dayField: string, fromDate: string) =>
    approved.get(`${id} ${dayField} ${fromDate}`) ?? [];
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
    const planned = [...(values.get(id) ?? [])].flatMap(([field, days]) =>
      days.map(({ fromDate, value }) => ({
        field,
        dayField: dayFieldOf(field),
        fromDate,
        value,
        approvedAt: approvedAt(id, dayFieldOf(field), fromDate),
      })),
    );
    found.set(id, [...managers, ...planned]);
  }
  return found;
}

// When approvals since the earliest of the changes given began gave each later day they plan from,
// by person, day field and day. An approval records a value's day beside it, so the day field names
// the approval that planned a value for that day, even one leaving the value as it was.
async function readDaysApproved(
  transaction: Transaction,
  rows: readonly Row[],
  today: string,
): Promise<Map<string, Date[]>> {
  const since = new Date(Math.min(...rows.map((row) => +row.since)));
  const dayFields = [
    ...new Set(
      rows.flatMap((row) => laterDaysIn(row, today).map(([field]) => field)),
    ),
  ];
  const approved = new Map<string, Date[]>();
  for (const chunk of inChunks([
    ...new Set(rows.map(({ recordId }) => recordId)),
  ])) {
    const found = await transaction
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
          gt(changeSets.madeAt, since),
          eq(changes.recordType, "person"),
          inArray(changes.recordId, chunk),
          inArray(changes.field, dayFields),
        ),
      );
    for (const { recordId, field, newValue, madeAt } of found) {
      const key = `${recordId} ${field} ${String(newValue)}`;
      approved.set(key, [...(approved.get(key) ?? []), madeAt]);
    }
  }
  return approved;
}
