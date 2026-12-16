// SPDX-License-Identifier: Apache-2.0

// Keeps everyone's private changes meaning what their makers meant once an approval makes the
// published draft under them live. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { type Change, type Transaction } from "./changes.ts";
import { emptied, wantsNoDraft } from "./draft-records.ts";
import { chunksByKind } from "./draft-makers.ts";
import { type Row } from "./private-versions.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change to a record once its addition is approved: its own fields as a change to the
// live record, or, where it took the addition back, the live record's removal.
export function onceAdded(row: Row): Row {
  if (wantsNoDraft(row)) return { ...row, action: "deleted", fields: {} };
  const own = Object.keys(row.startedFrom);
  if (row.action !== "created" || own.length === 0) return row;
  return {
    ...row,
    action: "changed",
    fields: Object.fromEntries(
      own.map((field) => [
        field,
        // The field is one of the change's own, named just above.
        // eslint-disable-next-line security/detect-object-injection
        row.fields[field] ?? emptied(field),
      ]),
    ),
  };
}

// When a change holds from, by the value it goes with, which it follows rather than being put back
// itself, unless the day alone was put back.
export const valueOfDay: ReadonlyMap<string, string> = new Map([
  ["managerFrom", "managerId"],
  ["leadFrom", "leadId"],
  ["hireLeadFrom", "leadId"],
]);

// A private change that only moved a later lead to today, once that lead's draft is approved: it
// chose the lead, whose day it left out, so it keeps them as its own, from today.
function withLeadChosen(
  row: Row,
  approved: readonly Pick<Change, "field" | "oldValue">[],
): Row {
  const lead = approved.find(({ field }) => field === "leadId");
  const movedDay = [...valueOfDay].some(
    ([day, value]) =>
      value === "leadId" &&
      Object.hasOwn(row.startedFrom, day) &&
      !Object.hasOwn(row.fields, day),
  );
  return lead === undefined ||
    !movedDay ||
    Object.hasOwn(row.startedFrom, "leadId")
    ? row
    : { ...row, startedFrom: { ...row.startedFrom, leadId: lead.oldValue } };
}

// A private change that puts a field of the published draft back to its live value holds no value
// for it, so it would be lost as the draft's is approved. It takes the value live until then.
export function oncePutBack(
  given: Row,
  approved: readonly Pick<Change, "field" | "oldValue">[],
): Row {
  if (given.action !== "changed") return given;
  const row = withLeadChosen(given, approved);
  const followsValue = (field: string) => {
    const value = valueOfDay.get(field);
    return value !== undefined && Object.hasOwn(row.startedFrom, value);
  };
  const putBack = approved.filter(
    ({ field }) =>
      !followsValue(field) &&
      Object.hasOwn(row.startedFrom, field) &&
      !Object.hasOwn(row.fields, field),
  );
  if (putBack.length === 0) return row;
  // A field an approval changes twice was live as the first has it.
  const values = [...putBack]
    .reverse()
    .map(({ field, oldValue }) => [field, oldValue ?? emptied(field)] as const);
  return { ...row, fields: { ...row.fields, ...Object.fromEntries(values) } };
}

// Rewrites everyone's private changes to the records an approval changed.
export async function keepOverApproved(
  transaction: Transaction,
  approved: readonly Change[],
): Promise<void> {
  for (const [recordType, chunks] of chunksByKind(approved)) {
    for (const chunk of chunks) {
      const rows = await transaction
        .select()
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            inArray(privateChanges.recordId, chunk),
          ),
        );
      for (const row of rows) {
        const made = approved.filter(
          (change) => changeKey(change) === changeKey(row),
        );
        const now = made.some(({ action }) => action === "created")
          ? onceAdded(row)
          : oncePutBack(row, made);
        if (now === row) continue;
        await transaction
          .update(privateChanges)
          .set({
            action: now.action,
            fields: now.fields,
            startedFrom: now.startedFrom,
            writtenAt: new Date(),
          })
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
