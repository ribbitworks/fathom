// SPDX-License-Identifier: Apache-2.0

// The records a change set changed, and putting back the live ones as they were. Part of the data
// access layer.

import {
  datedValues,
  fields,
  fieldValues,
  listItems,
  lists,
  people,
  plannedHires,
  savedViews,
} from "@fathom/db";
import type {
  PrivateRecordKind,
  RecordType as PlanRecordType,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { type Actor, seesSensitivity, storedTier } from "../access.ts";
import { ConflictError } from "../errors.ts";
import type {
  Change,
  RecordType,
  StoredChange,
  Transaction,
} from "./changes.ts";
import { draftsUse, takenEmployeeIds } from "./drafted-values.ts";
import { checkLiveList, checkValuesFit, lockFields } from "./fields.ts";
import { lockChoices, placeChoice, refuseIfUsed } from "./list-rules.ts";
import { keepDatedValues, readDatedColumnIds } from "./dated-column-values.ts";
import {
  managerAllowed,
  type ManagerColumns,
  managerColumnsAmong,
  refuseHireLoopsLive,
  refuseUnmarkingPlanned,
} from "./hire-checks.ts";
import { readHireTier } from "./hire-fields.ts";
import { readToday } from "./today.ts";
import { text as textOrNull } from "./reporting.ts";
import {
  type FieldRow,
  fieldOfValue,
  valueField,
  writeValues,
} from "./values.ts";

export const changedSince =
  "This has been changed since, so it can no longer be undone.";

export const givenBackSince =
  "Its other makers have their parts back, so this can no longer be undone.";

export const onlyMakerUndoes = "Only the person who made a change can undo it.";

// The order kinds of record are put back in, so a record comes back before those that belong to it.
// Deletions run in the opposite order.
const kindOrder: readonly RecordType[] = [
  "list",
  "list-item",
  "choice-order",
  "field",
  "person",
  "planned-hire",
  "feature-team",
  "saved-view",
];

export const byKind = (record: Undone) => kindOrder.indexOf(record.recordType);

// How many kinds of record are ordered.
export const kindsInOrder = kindOrder.length;

// The table each kind of record is kept in. A list's choice order is only ever changed live by
// approving, which cannot be undone.
const tables = {
  list: lists,
  "list-item": listItems,
  field: fields,
  person: people,
  "planned-hire": plannedHires,
  "saved-view": savedViews,
} as const;
const tableOf = (record: Undone) =>
  tables[record.recordType as keyof typeof tables];

type Convert = (value: unknown) => unknown;
const text: Convert = (value) => String(value);
const flag: Convert = (value) => value === true;
// A tier the server no longer knows is put back as the most sensitive.
const sensitiveTier: Convert = (value) => storedTier(value);
// Put back as recorded: a hire's temporary number and a size's weight, each a number or none, and a
// view's definition, read back through the view's own checks whenever it is read.
const asStored: Convert = (value) => value;

// The database columns each kind of record has, as the change history names its fields, and how to
// read each column's value from the history. Other fields, such as a record's place in its order or
// a person's values for a column, are put back separately.
const columnsOf: Record<
  Exclude<
    RecordType,
    "choice-order" | "message" | PlanRecordType | PrivateRecordKind
  >,
  Readonly<Record<string, Convert>>
> = {
  list: {
    name: text,
    description: text,
    visibility: sensitiveTier,
    retired: flag,
  },
  "list-item": {
    listId: text,
    label: text,
    description: text,
    retired: flag,
    meaning: textOrNull,
    weight: asStored,
  },
  field: {
    tableName: text,
    name: text,
    type: text,
    // A web link column has no list, and a choice column no visibility, which are never recorded.
    listId: text,
    visibility: sensitiveTier,
    multiple: flag,
    required: flag,
  },
  // A person's position and manager mark are kept by day, and change only on approving, which can't
  // be undone, so they are never put back here; nor is a removed person, who has no position to have.
  person: {
    preferredName: text,
    employeeId: text,
    startDate: textOrNull,
    endDate: textOrNull,
    stateId: textOrNull,
  },
  // Feature teams change only through drafts, so their live rows are never put back here.
  "feature-team": {},
  // A hire's manager is recorded as one field, a person or a planned hire, and put back into the
  // column for its kind.
  "planned-hire": {
    name: textOrNull,
    requisition: textOrNull,
    temporaryNumber: asStored,
    positionId: text,
    targetDate: textOrNull,
    stateId: text,
    managerId: textOrNull,
    isManager: flag,
    filledBy: textOrNull,
  },
  "saved-view": {
    tableName: text,
    name: text,
    scope: text,
    definition: asStored,
    createdBy: text,
  },
};

export interface Undone {
  recordType: RecordType;
  id: string;
  action: Change["action"];
  // Whether the change was to the record's draft.
  draft: boolean;
  // The values before the change, by field, which undoing puts back.
  old: Map<string, unknown>;
}

// The records a change set changed, in the order first changed, each with its old values.
export function recordsOf(rows: readonly StoredChange[]): Undone[] {
  const records = new Map<string, Undone>();
  for (const row of rows) {
    const key = `${row.recordType} ${row.recordId} ${String(row.draft)}`;
    const record = records.get(key) ?? {
      recordType: row.recordType as RecordType,
      id: row.recordId,
      action: row.action,
      draft: row.draft,
      old: new Map<string, unknown>(),
    };
    record.old.set(row.field, row.oldValue);
    records.set(key, record);
  }
  return [...records.values()];
}

// Where a planned hire's manager goes: a person's column, or a planned hire's.
export type ManagerColumnsOf = (managerId: string | null) => ManagerColumns;

const recordedManager = (record: Undone): string | null => {
  const { managerId } = recordedColumns(record);
  return typeof managerId === "string" ? managerId : null;
};

// The planned hires among records an undo puts back that name a planned manager.
const hiresPutBackUnderHires = (
  records: readonly Undone[],
  managerColumns: ManagerColumnsOf,
): string[] =>
  records
    .filter(
      (record) =>
        record.recordType === "planned-hire" &&
        managerColumns(recordedManager(record)).managerHireId !== null,
    )
    .map(({ id }) => id);

// Where each planned hire an undo puts back takes its manager. A manager the hire may no longer
// have, such as one removed or being filled since, is a change since. A planned manager is never
// removed with a hire reporting to it, so none is made again by the same undo.
async function hireManagersPutBack(
  transaction: Transaction,
  records: readonly Undone[],
  editor: string,
): Promise<ManagerColumnsOf> {
  const managerIds = [
    ...new Set(
      records
        .filter(
          ({ recordType, action }) =>
            recordType === "planned-hire" && action !== "created",
        )
        .map(recordedManager)
        .filter((managerId) => managerId !== null),
    ),
  ];
  for (const managerId of managerIds) {
    if (!(await managerAllowed(transaction, managerId, editor))) {
      throw new ConflictError(changedSince);
    }
  }
  return managerColumnsAmong(transaction, managerIds);
}

// The record's database columns as they were before the change, a planned hire's manager in the
// column for its kind.
function columnValues(
  record: Undone,
  managerColumns: ManagerColumnsOf,
): Record<string, unknown> {
  const values = recordedColumns(record);
  return record.recordType === "planned-hire" && "managerId" in values
    ? { ...values, ...managerColumns(recordedManager(record)) }
    : values;
}

// The record's database columns as the change history recorded them.
function recordedColumns(record: Undone): Record<string, unknown> {
  // Changes to the plan's records, and the planning settings' live ones, are refused before any is
  // put back.
  const columns = columnsOf[record.recordType as keyof typeof columnsOf];
  return Object.fromEntries(
    [...record.old].flatMap(([field, value]) =>
      Object.hasOwn(columns, field)
        ? // The field is one of the record's own columns, checked just above.
          // eslint-disable-next-line security/detect-object-injection
          [[field, (columns[field] as Convert)(value)]]
        : [],
    ),
  );
}

// Checks that putting back a record's old settings still holds with the data as it is now: an ID
// must be one no other person or hire has taken since, a list can be retired only while no column
// draws on it, and a column's settings must fit its values.
async function checkFits(
  transaction: Transaction,
  record: Undone,
  values: Record<string, unknown>,
): Promise<void> {
  const putBackId = values.employeeId ?? values.requisition;
  if (
    typeof putBackId === "string" &&
    (await takenEmployeeIds(transaction, [putBackId], [record.id], undefined))
      .length > 0
  ) {
    throw new ConflictError(changedSince);
  }
  if (record.recordType === "list" && values.retired === true) {
    await refuseIfUsed(transaction, record.id, "retired", undefined);
  }
  if (record.recordType === "field") {
    for (const current of await lockFields(transaction)) {
      if (current.id === record.id) {
        await checkColumnFits(transaction, current, { ...current, ...values });
      }
    }
  }
}

// Checks that a column's settings, put back by an undo, fit the values it holds now, and that a
// list it is put back on is still live: a column on any table, or on a private page.
export async function checkColumnFits(
  transaction: Transaction,
  current: FieldRow,
  wanted: FieldRow,
): Promise<void> {
  await checkValuesFit(transaction, current, wanted, undefined);
  if (wanted.listId !== null && wanted.listId !== current.listId) {
    await checkLiveList(transaction, wanted.listId);
  }
}

// Where to put back a choice or column: after the record it followed, at the top, or at the end if
// the one it followed is gone.
function placeFor(
  after: unknown,
  others: readonly { id: string }[],
): { after: string | null } | "end" {
  if (after === null) return { after: null };
  return typeof after === "string" && others.some((row) => row.id === after)
    ? { after }
    : "end";
}

// Puts back a choice's place and a person's values for each column.
async function putBackPlaceAndValues(
  transaction: Transaction,
  record: Undone,
): Promise<void> {
  const { id, old } = record;
  if (old.has("order") && record.recordType === "list-item") {
    const choices = await transaction
      .select({ listId: listItems.listId })
      .from(listItems)
      .where(eq(listItems.id, id));
    for (const { listId } of choices) {
      await placeChoice(
        transaction,
        listId,
        id,
        placeFor(old.get("order"), await lockChoices(transaction, listId)),
      );
    }
  }
  const fieldIds = [...old.keys()].flatMap(
    (field) => fieldOfValue(field) ?? [],
  );
  const dated = await readDatedColumnIds(transaction, fieldIds);
  const today = dated.size === 0 ? null : await readToday(transaction);
  for (const fieldId of fieldIds) {
    const value = old.get(valueField(fieldId));
    // Only people's values change live outside approving; a hire's change only in its draft. A
    // value that changes over time is put back from today.
    if (dated.has(fieldId)) {
      await keepDatedValues(
        transaction,
        [{ personId: id, fieldId, value }],
        today,
      );
    } else {
      await writeValues(transaction, id, fieldId, value, "person");
    }
  }
}

// Makes a deleted record again, with the same identifier.
async function recreate(
  transaction: Transaction,
  record: Undone,
  managerColumns: ManagerColumnsOf,
): Promise<void> {
  const row: Record<string, unknown> = {
    ...columnValues(record, managerColumns),
    id: record.id,
  };
  // A person or hire whose history was recorded before Position was built in has none to put back.
  if (
    (record.recordType === "person" || record.recordType === "planned-hire") &&
    row.positionId === undefined
  ) {
    throw new ConflictError(changedSince);
  }
  await checkFits(transaction, record, row);
  // Each table takes the columns read for its own kind of record.
  await transaction
    .insert(tableOf(record))
    .values(row as typeof people.$inferInsert);
  await putBackPlaceAndValues(transaction, record);
}

// Puts back the old values of a record that was changed.
async function restore(
  transaction: Transaction,
  record: Undone,
  managerColumns: ManagerColumnsOf,
): Promise<void> {
  const set = columnValues(record, managerColumns);
  await checkFits(transaction, record, set);
  if (Object.keys(set).length > 0) {
    const table = tableOf(record);
    await transaction.update(table).set(set).where(eq(table.id, record.id));
  }
  await putBackPlaceAndValues(transaction, record);
}

// Puts back the live records a change set removed or changed, kinds in order. A planned hire put back
// under a planned manager may not end up reporting to itself, nor a planned manager lose Has reports
// while hires report to it.
export async function putBackLive(
  transaction: Transaction,
  actor: Actor,
  records: readonly Undone[],
): Promise<void> {
  const managerColumns = await hireManagersPutBack(
    transaction,
    records,
    actor.user.id,
  );
  for (const record of records.filter(({ action }) => action === "deleted")) {
    await recreate(transaction, record, managerColumns);
  }
  for (const record of records.filter(({ action }) => action === "changed")) {
    await restore(transaction, record, managerColumns);
    // A planned manager's Has reports stays ticked while hires report to it.
    if (
      record.recordType === "planned-hire" &&
      recordedColumns(record).isManager === false
    ) {
      await refuseUnmarkingPlanned(
        transaction,
        record.id,
        actor.user.id,
        changedSince,
      );
    }
  }
  const underHires = hiresPutBackUnderHires(
    records.filter(({ action }) => action !== "created"),
    managerColumns,
  );
  if (underHires.length > 0) {
    const tierOf = await readHireTier(transaction);
    await refuseHireLoopsLive(
      transaction,
      underHires,
      seesSensitivity(actor, tierOf("positionId")),
    );
  }
}

// Refuses to delete a list or column that something added since belongs to: a choice in the list, a
// column drawing on the list, or a value in the column. The database refuses for choices and people.
async function refuseIfHeld(
  transaction: Transaction,
  record: Undone,
): Promise<void> {
  // Drafts hold choices and values without the database knowing.
  if (
    (record.recordType === "field" &&
      (await draftsUse(transaction, { column: record.id }, undefined))) ||
    (record.recordType === "list-item" &&
      (await draftsUse(transaction, { choice: record.id }, undefined)))
  ) {
    throw new ConflictError(changedSince);
  }
  const holders = {
    list: async () =>
      transaction.$count(listItems, eq(listItems.listId, record.id)),
    // A column that changes over time keeps its values in dated_values alone.
    field: async () =>
      (await transaction.$count(
        fieldValues,
        eq(fieldValues.fieldId, record.id),
      )) +
      (await transaction.$count(
        datedValues,
        eq(datedValues.fieldId, record.id),
      )),
  };
  if (record.recordType === "list" || record.recordType === "field") {
    if ((await holders[record.recordType]()) > 0) {
      throw new ConflictError(changedSince);
    }
  }
  // A built-in list's own column, or a column added since, draws on the list.
  if (record.recordType === "list") {
    await refuseIfUsed(transaction, record.id, "removed", undefined);
  }
}

// Deletes a record the change set created.
export async function remove(
  transaction: Transaction,
  record: Undone,
): Promise<void> {
  await refuseIfHeld(transaction, record);
  const table = tableOf(record);
  await transaction.delete(table).where(eq(table.id, record.id));
}

// A change as stored or as made, enough to reverse it.
type Reversible = Pick<
  StoredChange,
  "recordId" | "action" | "field" | "oldValue" | "newValue"
> & {
  recordType: string;
  tier: string;
  draft?: boolean | undefined;
  peopleDays?: StoredChange["peopleDays"];
};

// The changes undoing makes: each change reversed, in the opposite order.
export function reversed(rows: readonly Reversible[]): Change[] {
  const opposite = new Map<string, Change["action"]>([
    ["created", "deleted"],
    ["deleted", "created"],
  ]);
  return [...rows].reverse().map((row) => ({
    recordType: row.recordType as RecordType,
    recordId: row.recordId,
    action: opposite.get(row.action) ?? "changed",
    field: row.field,
    tier: storedTier(row.tier),
    oldValue: row.newValue,
    newValue: row.oldValue,
    ...(row.draft === undefined ? {} : { draft: row.draft }),
    ...(row.peopleDays == null
      ? {}
      : {
          peopleDays: {
            ...row.peopleDays,
            old: row.peopleDays.new,
            new: row.peopleDays.old,
          },
        }),
  }));
}
