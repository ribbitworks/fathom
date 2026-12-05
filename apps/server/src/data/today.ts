// SPDX-License-Identifier: Apache-2.0

// Fathom's time zone, and today in it. Part of the data access layer.

import { appInfo, type Reader } from "@fathom/db";
import { dayIn } from "@fathom/shared";
import { eq, type SQL, sql } from "drizzle-orm";

export const timeZoneKey = "time-zone";

// Locked for a change when asked, so two changes made at once are recorded one after the other.
export async function readTimeZone(
  reader: Reader,
  { lock = false } = {},
): Promise<string> {
  const query = reader
    .select({ value: appInfo.value })
    .from(appInfo)
    .where(eq(appInfo.key, timeZoneKey));
  const [row] = await (lock ? query.for("update") : query);
  if (row === undefined)
    throw new Error("The time zone is missing; apply the migrations");
  return row.value;
}

// When today began in Fathom's time zone, for counting what an account did today.
export const startOfToday = (timeZone: string): SQL =>
  sql`(now() AT TIME ZONE ${timeZone})::date::timestamp AT TIME ZONE ${timeZone}`;

// Today, in Fathom's time zone.
export async function readToday(reader: Reader): Promise<string> {
  return dayIn(await readTimeZone(reader));
}
