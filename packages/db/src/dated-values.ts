// SPDX-License-Identifier: Apache-2.0

// Reading a person's built-in details and column values as they are on a day, and the rows that keep
// the details from a day.

import { type SQL, sql } from "drizzle-orm";
import { type AnyPgColumn, alias } from "drizzle-orm/pg-core";
import {
  type DatedBuiltIn,
  datedBuiltIns,
  datedValues,
  fromDay,
} from "./schema-columns.ts";

// The value of a person's built-in detail in force on a day: the latest row from that day or before,
// the first counting as the earliest.
const inForce = (
  builtIn: DatedBuiltIn,
  personId: AnyPgColumn | SQL,
  day: string,
) =>
  // The detail is one of the fixed built-in details.
  // eslint-disable-next-line security/detect-object-injection
  sql`(SELECT ${sql.identifier(datedBuiltIns[builtIn])} FROM ${datedValues} WHERE ${datedValues.personId} = ${personId} AND ${datedValues.builtIn} = ${builtIn} AND ${fromDay(datedValues.fromDate)} <= ${day} ORDER BY ${fromDay(datedValues.fromDate)} DESC LIMIT 1)`;

const later = alias(datedValues, "later");

// Whether a column's row is of the latest day on or before the day given, or the first, of its
// person and column.
export const columnRowInForceOn = (day: string): SQL =>
  sql`${fromDay(datedValues.fromDate)} = (SELECT max(${fromDay(later.fromDate)}) FROM ${datedValues} ${later} WHERE ${later.personId} = ${datedValues.personId} AND ${later.fieldId} = ${datedValues.fieldId} AND ${fromDay(later.fromDate)} <= ${day})`;

// Every person has a position from the start, so one is always in force.
export const positionOn = (personId: AnyPgColumn | SQL, day: string) =>
  sql<string>`${inForce("positionId", personId, day)}`;

export const managerMarkOn = (personId: AnyPgColumn | SQL, day: string) =>
  sql<boolean>`${inForce("isManager", personId, day)}`;

// The built-in details of a person to keep from a day: only those given.
export interface DatedDetails {
  personId: string;
  positionId?: string | undefined;
  isManager?: boolean | undefined;
}

// The rows keeping the details given from the day given, or from the start.
export const datedRows = (
  { personId, positionId, isManager }: DatedDetails,
  fromDate: string | null,
) => [
  ...(positionId === undefined
    ? []
    : [
        {
          personId,
          builtIn: "positionId" as const,
          fromDate,
          choiceId: positionId,
        },
      ]),
  ...(isManager === undefined
    ? []
    : [{ personId, builtIn: "isManager" as const, fromDate, flag: isManager }]),
];
