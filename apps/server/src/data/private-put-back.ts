// SPDX-License-Identifier: Apache-2.0

// Keeps the values private changes put back as they were live, once an approval changes them. Part
// of the data access layer.

import { privateChanges } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { type Change, type Transaction } from "./changes.ts";
import { emptied } from "./draft-records.ts";
import { chunksByKind } from "./draft-makers.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change that puts a field of the published draft back to its live value holds no value
// for it, so it would be lost as the draft's is approved. It takes the value live until then.
export async function keepPutBack(
  transaction: Transaction,
  approved: readonly Change[],
): Promise<void> {
  const changed = approved.filter(({ action }) => action === "changed");
  for (const [recordType, chunks] of chunksByKind(changed)) {
    for (const chunk of chunks) {
      const rows = await transaction
        .select()
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            eq(privateChanges.action, "changed"),
            inArray(privateChanges.recordId, chunk),
          ),
        );
      for (const row of rows) {
        const putBack = changed.filter(
          (change) =>
            changeKey(change) === changeKey(row) &&
            Object.hasOwn(row.startedFrom, change.field) &&
            !Object.hasOwn(row.fields, change.field),
        );
        if (putBack.length === 0) continue;
        const values = Object.fromEntries(
          putBack.map(({ field, oldValue }): [string, unknown] => [
            field,
            oldValue ?? emptied(field),
          ]),
        );
        await transaction
          .update(privateChanges)
          .set({ fields: { ...row.fields, ...values } })
          .where(
            and(
              eq(privateChanges.recordType, row.recordType),
              eq(privateChanges.recordId, row.recordId),
              eq(privateChanges.userId, row.userId),
            ),
          );
      }
    }
  }
}
