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
import { and, eq, inArray, isNull } from "drizzle-orm";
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
