// SPDX-License-Identifier: Apache-2.0

// Reading a person's built-in details as they are on a day, and the rows that keep them from a day.

import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  type DatedBuiltIn,
  datedBuiltIns,
  datedValues,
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
  sql`(SELECT ${sql.identifier(datedBuiltIns[builtIn])} FROM ${datedValues} WHERE ${datedValues.personId} = ${personId} AND ${datedValues.builtIn} = ${builtIn} AND coalesce(${datedValues.fromDate}, '-infinity'::date) <= ${day} ORDER BY coalesce(${datedValues.fromDate}, '-infinity'::date) DESC LIMIT 1)`;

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
