// SPDX-License-Identifier: Apache-2.0

// Fathom's time zone, and today in it. Part of the data access layer.

import { appInfo, type Reader } from "@fathom/db";
import { dayIn } from "@fathom/shared";
import { eq } from "drizzle-orm";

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

// Today, in Fathom's time zone.
export async function readToday(reader: Reader): Promise<string> {
  return dayIn(await readTimeZone(reader));
}
