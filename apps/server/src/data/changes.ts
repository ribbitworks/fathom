// SPDX-License-Identifier: Apache-2.0

// Records the change history: every change to Fathom's data, with its old and new values, grouped
// into the change sets saved together. Part of the data access layer, the only server code that
// queries the database. Changes to people are recorded as changes to their drafts until approved.

import {
  type ChangeMaker,
  type ChangeRecord,
  type ChangeSetKind,
  changes,
  type Database,
  databaseCodes,
  hasDatabaseCode,
  type PeopleDays,
  recordChanges as recordChangeSet,
} from "@fathom/db";
import type {
  DraftKind,
  RecordType as PlanRecordType,
  Tier,
} from "@fathom/shared";
import { and, eq, inArray, type SQL } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { kindsWhere } from "./change-set-kinds.ts";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// The kinds of record whose changes are recorded. A person's column values are recorded on the
// person, one field for each column, so the person's history holds all of their details. The plan's records, such as release streams,
// are recorded field by field. A private page's columns are kinds of their own, apart from other
// tables' columns, since only the page's maker may see them, and so are its rows, with their values.
export type RecordType =
  | "list"
  | "list-item"
  | "choice-order"
  | "field"
  | "person"
  | "planned-hire"
  | "feature-team"
  | "saved-view"
  | "message"
  | PrivateRecordType
  | PlanRecordType;

export const privateRecordTypes = [
  "private-page",
  "private-column",
  "private-row",
] as const;

export type PrivateRecordType = (typeof privateRecordTypes)[number];

export const isPrivateRecordType = (type: string): type is PrivateRecordType =>
  privateRecordTypes.some((privateType) => privateType === type);

export interface Change {
  recordType: RecordType;
  recordId: string;
  action: "created" | "changed" | "deleted";
  field: string;
  tier: Tier;
  // Null when the field had no value, as before a record is created or after it is deleted.
  oldValue: unknown;
  newValue: unknown;
  // Whether the change is to the record's draft rather than to the live record.
  draft?: boolean;
  // Whether a change in a discard leaves the record's draft in place.
  keepsDraft?: boolean;
  // The change this one takes back, for a private change given up.
  takesBack?: number;
  // The days a change to a feature team's members or lead gives people.
  peopleDays?: PeopleDays | null;
}

// The change set a change was saved in, which undoing it names; null when nothing changed.
export type ChangeSetId = string | null;

// A change as the change history stores it.
export type StoredChange = typeof changes.$inferSelect;

// What a change returns, and the change set it was saved in, which undoing it names; null when
// nothing changed.
export interface Saved<Result> {
  result: Result;
  changeSetId: string | null;
}

// What adding records returns: what a change returns, and the new records' identifiers in the order
// asked.
export type Added<Result> = Saved<Result> & { ids: string[] };

// A value as JSON with each object's keys in order, since the database's JSON keeps keys in an
// order of its own, so a link read back from a draft is the same as the link written.
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, held: unknown) =>
    held !== null && typeof held === "object" && !Array.isArray(held)
      ? Object.fromEntries(
          Object.entries(held).sort(([a], [b]) => a.localeCompare(b)),
        )
      : held,
  );
}

export function sameValue(first: unknown, second: unknown): boolean {
  return stableJson(first) === stableJson(second);
}

// The changes between two versions of a record, one for each field that differs. A missing version
// is the record before it was created or after it was deleted. Each field is General unless the
// record's tiers say otherwise.
export function changesBetween<Fields extends Record<string, unknown>>(
  recordType: RecordType,
  id: string,
  action: Change["action"],
  before: Fields | undefined,
  after: Fields | undefined,
  fields: readonly (keyof Fields & string)[],
  tierOf: (field: string) => Tier = () => "general",
): Change[] {
  return fields.flatMap((field) => {
    // The field is always one of the fixed fields its caller names.
    /* eslint-disable security/detect-object-injection */
    const oldValue = before?.[field] ?? null;
    const newValue = after?.[field] ?? null;
    /* eslint-enable security/detect-object-injection */
    return sameValue(oldValue, newValue)
      ? []
      : [
          {
            recordType,
            recordId: id,
            action,
            field,
            tier: tierOf(field),
            oldValue,
            newValue,
          },
        ];
  });
}

// Whether a change failed because another, saved at the same moment, was in its way, so it can
// simply be tried again.
export function savedAtSameMoment(error: unknown): boolean {
  return [
    databaseCodes.deadlockDetected,
    databaseCodes.serializationFailure,
  ].some((code) => hasDatabaseCode(error, code));
}

// Runs a change, answering a name already taken plainly.
export async function refusingDuplicates<Result>(
  // The refusal, with the field it names where the page shows it under one.
  refusal: string | { message: string; field: string },
  change: () => Promise<Result>,
): Promise<Result> {
  try {
    return await change();
  } catch (error) {
    if (hasDatabaseCode(error, databaseCodes.uniqueViolation)) {
      throw typeof refusal === "string"
        ? new ConflictError(refusal)
        : new ConflictError(refusal.message, refusal.field);
    }
    throw error;
  }
}

const editingKinds = kindsWhere(({ editing }) => editing);

// Records changes as one change set, in the transaction that makes them, the way the seed data
// command does too. Changes to drafts are the maker's own, unpublished, until they publish them,
// unless they are to published drafts themselves.
export async function recordChanges(
  transaction: Pick<Database, "insert">,
  maker: Actor,
  made: readonly Change[],
  kind: ChangeSetKind = "edit",
  unpublished?: boolean,
  madeAt?: SQL,
  undoes?: string,
): Promise<string | null> {
  return recordChangesAs(
    transaction,
    { userId: maker.user.id, roleId: maker.roleId },
    made,
    kind,
    unpublished,
    madeAt,
    undoes,
  );
}

// The records of the kinds given a change set changed, by identifier, once each; none for no
// change set.
export async function recordsChangedIn(
  reader: Pick<Database, "selectDistinct">,
  changeSetId: string | null,
  recordTypes: readonly DraftKind[],
): Promise<string[]> {
  if (changeSetId === null) return [];
  const rows = await reader
    .selectDistinct({ recordId: changes.recordId })
    .from(changes)
    .where(
      and(
        eq(changes.changeSetId, changeSetId),
        inArray(changes.recordType, [...recordTypes]),
      ),
    );
  return rows.map(({ recordId }) => recordId);
}

// Records changes as recordChanges does, for a user and role that need not be the actor's.
export async function recordChangesAs(
  transaction: Pick<Database, "insert">,
  maker: ChangeMaker,
  made: readonly ChangeRecord[],
  kind: ChangeSetKind,
  unpublished = editingKinds.includes(kind) &&
    made.some(({ draft }) => draft === true),
  madeAt?: SQL,
  undoes?: string,
): Promise<string | null> {
  return recordChangeSet(
    transaction,
    maker,
    made,
    kind,
    unpublished,
    madeAt,
    undoes,
  );
}
