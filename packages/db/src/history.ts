// SPDX-License-Identifier: Apache-2.0

// Recording the change history, shared by the server's data access layer and the seed data command,
// so both record changes the same way. Each change is one field of one record, with its sensitivity
// tier and its old and new values; changes saved together are one change set.

import { randomUUID } from "node:crypto";
import type { SQL } from "drizzle-orm";
import type { Database } from "./client.ts";
import { changes, changeSets } from "./schema.ts";
import type { PeopleDays } from "./schema-changes.ts";

export interface ChangeRecord {
  // The kind of record changed, such as "person".
  recordType: string;
  recordId: string;
  action: "created" | "changed" | "deleted";
  field: string;
  tier: string;
  // Null when the field had no value, as before a record is created or after it is deleted.
  oldValue: unknown;
  newValue: unknown;
  // Whether the change is to the record's draft rather than to the live record.
  draft?: boolean;
  // Whether a change in a discard leaves the record's draft in place.
  keepsDraft?: boolean;
  // Whether a change in a discard took back its maker's own private change.
  takesBackOwn?: boolean;
  // The change this one takes back, for a private change given up.
  takesBack?: number;
  peopleDays?: PeopleDays | null;
}

// What a change set did: saved changes, or approved, rejected, discarded, or resubmitted drafts: rejected
// drafts sent for approval again unchanged; a user's private changes all discarded at once; a user's
// private changes withdrawn because their record is gone; or fields of a user's private changes
// given up, on publishing, for the values someone else changed them to; drafts rejected and given
// back to their makers; or what a rejection gave back to one maker, as their private change.
export type ChangeSetKind =
  | "edit"
  | "approval"
  | "rejection"
  | "discard"
  | "resubmission"
  | "withdrawal"
  | "gone"
  | "given-up"
  | "giving-back"
  | "given-back";

// The history field holding a person's values for a column: one field of the person per column.
export const valueField = (fieldId: string) => `value:${fieldId}`;

// The column a history field holds values for, or null for a record's own details.
export function fieldOfValue(field: string): string | null {
  return field.startsWith("value:") ? field.slice("value:".length) : null;
}

// Rows split into groups small enough for one statement each, since PostgreSQL takes at most
// 65,535 values in a statement, and a large paste or its undo records many thousands of changes.
export function inChunks<Row>(rows: readonly Row[], size = 1000): Row[][] {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, index) =>
    rows.slice(index * size, (index + 1) * size),
  );
}

// A value for each of the ids given, read a chunk of them a statement.
export async function readInChunks<Value>(
  ids: Iterable<string>,
  read: (chunk: string[]) => Promise<readonly { id: string; value: Value }[]>,
  size?: number,
): Promise<Map<string, Value>> {
  const found = new Map<string, Value>();
  for (const chunk of inChunks([...new Set(ids)], size)) {
    for (const { id, value } of await read(chunk)) found.set(id, value);
  }
  return found;
}

// Who made a change set: the user, and the role they were acting as, which is null only for an actor
// that reads no role from the database, as some tests make.
export interface ChangeMaker {
  userId: string;
  roleId: string | null;
}

// Records changes as one change set, in the transaction that makes them. The maker is null for
// Fathom itself, such as for seed data. With no changes, nothing is recorded, so there is never an
// empty change set, and the result is null; otherwise it is the change set's identifier. Private
// changes are seen only by their maker until submitted. A copy of changes saved before keeps their
// time, and an undo names the change set it undid.
export async function recordChanges(
  transaction: Pick<Database, "insert">,
  maker: ChangeMaker | null,
  made: readonly ChangeRecord[],
  kind: ChangeSetKind = "edit",
  isPrivate = false,
  madeAt?: Date | SQL,
  undoes?: string,
): Promise<string | null> {
  if (made.length === 0) return null;
  const changeSetId = randomUUID();
  await transaction.insert(changeSets).values({
    id: changeSetId,
    madeBy: maker?.userId ?? null,
    madeAsRoleId: maker?.roleId ?? null,
    kind,
    private: isPrivate,
    madeAt,
    undoes,
  });
  for (const chunk of inChunks(made)) {
    await transaction.insert(changes).values(
      chunk.map((change) => ({
        ...change,
        draft: change.draft ?? false,
        changeSetId,
      })),
    );
  }
  return changeSetId;
}
