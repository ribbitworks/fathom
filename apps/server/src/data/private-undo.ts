// SPDX-License-Identifier: Apache-2.0

// Undoing a change to a private page, its columns or rows: putting back what the change set took
// away, taking away what it added, and recording the undo as a new change set. Only the page's maker
// undoes its changes, while their role may make pages. Part of the data access layer.

import {
  changes,
  fields,
  fieldOfValue,
  privatePages,
  privateRows,
  type Reader,
  valueField,
} from "@fathom/db";
import {
  calculationSchema,
  isCalculatedType,
  isPrivateTable,
  makesPrivatePages,
  privateRecordKinds,
  type PrivateRecordKind,
  seesClass,
} from "@fathom/shared";
import { and, asc, eq, gt, inArray, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, storedTier } from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import {
  recordChanges,
  sameValue,
  type StoredChange,
  type Transaction,
} from "./changes.ts";
import { deletePageColumnOrder, writePageColumnOrder } from "./column-order.ts";
import { seesLinksTo, seesPrivateColumn } from "./column-types.ts";
import { checkLiveLists } from "./fields.ts";
import { withoutGoneFiles } from "./files-asked.ts";
import { withoutGoneLinks } from "./linked-records.ts";
import { columnsFollowed } from "./calculated-columns.ts";
import {
  checkedPageColumn,
  refuseRemovingFollowed,
} from "./private-lookups.ts";
import { refusePastCaps } from "./private-page-caps.ts";
import { lockPageOrder } from "./private-page-changes.ts";
import {
  changedSince,
  checkColumnFits,
  recordsOf,
  reversed,
  type Undone,
} from "./undo-records.ts";
import {
  type FieldRow,
  insertValues,
  privateTable,
  readColumnsById,
  valueRows,
  writeValues,
} from "./values.ts";

// Whether a change set changed a private page, or anything on one; such a change set changes
// nothing else.
export async function changesPrivatePage(
  reader: Reader,
  changeSetId: string,
): Promise<boolean> {
  const [found] = await reader
    .select({ id: changes.id })
    .from(changes)
    .where(
      and(
        eq(changes.changeSetId, changeSetId),
        inArray(changes.recordType, [...privateRecordKinds]),
      ),
    )
    .limit(1);
  return found !== undefined;
}

// Whether a change set changed a private page's saved view, whose table its history records.
export async function changesPrivateView(
  reader: Reader,
  changeSetId: string,
): Promise<boolean> {
  const tables = await reader
    .select({
      name: sql<unknown>`coalesce(${changes.newValue}, ${changes.oldValue})`,
    })
    .from(changes)
    .where(
      and(
        eq(changes.recordType, "saved-view"),
        eq(changes.field, "tableName"),
        inArray(
          changes.recordId,
          reader
            .select({ id: changes.recordId })
            .from(changes)
            .where(eq(changes.changeSetId, changeSetId)),
        ),
      ),
    );
  return tables.some(({ name }) => isPrivateTable(String(name)));
}

// A private page's changes are its maker's alone, so for anyone else, and for its maker once their
// role may no longer make pages, they are not there.
export function requirePrivateUndo(actor: Actor, madeBy: string | null): void {
  if (
    madeBy !== actor.user.id ||
    !actor.permissions.includes(makesPrivatePages)
  ) {
    throw new NotFoundError();
  }
}

// Whether a page's column follows others: a lookup or a calculated column.
const follows = (record: Undone) => {
  const type = String(record.old.get("type"));
  return type === "lookup" || isCalculatedType(type);
};
const followedBy = (record: Undone) =>
  record.recordType === "private-column" && follows(record)
    ? columnsFollowed(Object.fromEntries(record.old))
    : [];
const byKind = (first: Undone, second: Undone) =>
  privateRecordKinds.indexOf(first.recordType as PrivateRecordKind) -
  privateRecordKinds.indexOf(second.recordType as PrivateRecordKind);

// The records by kind, pages first, each column after those of the change set it follows, which may
// themselves follow others, so each is checked against its page with them in place. Loops are
// refused when made, so the walk ends.
function inputsFirst(records: readonly Undone[]): Undone[] {
  const columns = new Map(
    records
      .filter(({ recordType }) => recordType === "private-column")
      .map((record) => [record.id, record]),
  );
  const placed = new Set<Undone>();
  const ordered: Undone[] = [];
  const place = (record: Undone) => {
    if (placed.has(record)) return;
    placed.add(record);
    for (const id of followedBy(record)) {
      const input = columns.get(id);
      if (input !== undefined) place(input);
    }
    ordered.push(record);
  };
  for (const record of [...records].sort(byKind)) place(record);
  return ordered;
}

const text = (value: unknown) => String(value);
// A removed page's order of its columns, as its history kept it.
const recordedOrder = z.array(z.string()).catch([]);
const flag = (value: unknown) => value === true;
const calculationOf = (value: unknown) =>
  calculationSchema.nullable().parse(value);

// A field's value before the change, or as it is now when the change left it alone.
const putBack = <Value>(
  record: Undone,
  field: string,
  now: Value,
  convert: (value: unknown) => Value,
): Value => (record.old.has(field) ? convert(record.old.get(field)) : now);

// Where a page or row put back takes its place: the one it had, unless another has taken it since,
// and then after the others, so no two share one.
async function placeFor(
  transaction: Transaction,
  table: typeof privatePages | typeof privateRows,
  siblings: SQL,
  wanted: number,
): Promise<number> {
  const [place] = await transaction
    .select({
      taken: sql<boolean>`bool_or(${table.position} = ${wanted})`,
      next: sql<number>`coalesce(max(${table.position}), -1) + 1`,
    })
    .from(table)
    .where(siblings);
  return place?.taken === true ? place.next : wanted;
}

// The value rows of a row's values before the change.
const valuesBefore = (record: Undone) =>
  [...record.old].flatMap(([field, value]) => {
    const fieldId = fieldOfValue(field);
    return fieldId === null
      ? []
      : valueRows(record.id, fieldId, value, "private-row");
  });

// Who undoes, and the page's lookups and calculated columns taken off hidden from them, which are
// put back hidden.
interface PuttingBack {
  actor: Actor;
  keptHidden: ReadonlySet<string>;
}

interface PrivateUndo {
  recreate: (
    transaction: Transaction,
    record: Undone,
    putting: PuttingBack,
  ) => Promise<void>;
  restore: (
    transaction: Transaction,
    record: Undone,
    putting: PuttingBack,
  ) => Promise<void>;
  remove: (
    transaction: Transaction,
    id: string,
    putting: PuttingBack,
  ) => Promise<void>;
}

const undoers: Readonly<Record<PrivateRecordKind, PrivateUndo>> = {
  "private-page": {
    recreate: async (transaction, record) => {
      const userId = text(record.old.get("userId"));
      await transaction.insert(privatePages).values({
        id: record.id,
        userId,
        name: text(record.old.get("name")),
        position: await placeFor(
          transaction,
          privatePages,
          eq(privatePages.userId, userId),
          Number(record.old.get("position")),
        ),
        firstFieldId: text(record.old.get("firstFieldId")),
      });
      await writePageColumnOrder(
        transaction,
        record.id,
        recordedOrder.parse(record.old.get("columnOrder")),
      );
    },
    restore: async (transaction, record) => {
      // Locked, and not changed since, so still there.
      const [page] = await transaction
        .select()
        .from(privatePages)
        .where(eq(privatePages.id, record.id));
      const { name, position } = page as typeof privatePages.$inferSelect;
      await transaction
        .update(privatePages)
        .set({
          name: putBack(record, "name", name, text),
          position: putBack(record, "position", position, Number),
        })
        .where(eq(privatePages.id, record.id));
    },
    remove: async (transaction, id) => {
      await transaction.delete(privatePages).where(eq(privatePages.id, id));
      await deletePageColumnOrder(transaction, id);
    },
  },
  "private-column": {
    recreate: async (transaction, record, { actor, keptHidden }) => {
      const listId = putBack<string | null>(record, "listId", null, text);
      await checkLiveLists(transaction, listId === null ? [] : [listId]);
      const asText = (field: string) =>
        putBack<string | null>(record, field, null, text);
      const pageId = text(record.old.get("pageId"));
      await transaction.insert(fields).values(
        await checkedPageColumn(
          transaction,
          actor,
          pageId,
          {
            id: record.id,
            tableName: privateTable,
            pageId,
            name: text(record.old.get("name")),
            type: text(record.old.get("type")),
            listId,
            visibility: asText("visibility"),
            linkedTable: asText("linkedTable"),
            unit: asText("unit"),
            multiple: flag(record.old.get("multiple")),
            required: flag(record.old.get("required")),
            calculation: putBack(record, "calculation", null, calculationOf),
            lookupVia: asText("lookupVia"),
            lookupShows: asText("lookupShows"),
            dated: false,
          },
          {
            adding: true,
            keptHidden: keptHidden.has(record.id),
            undoing: true,
          },
        ),
      );
    },
    restore: async (transaction, record, { actor }) => {
      // Its page is locked, and it is not changed since, so still there.
      const [column] = await transaction
        .select()
        .from(fields)
        .where(eq(fields.id, record.id));
      const current = column as FieldRow;
      const wanted = await checkedPageColumn(
        transaction,
        actor,
        String(current.pageId),
        {
          ...current,
          name: putBack(record, "name", current.name, text),
          listId: putBack(record, "listId", current.listId, text),
          visibility: putBack(record, "visibility", current.visibility, text),
          multiple: putBack(record, "multiple", current.multiple, flag),
          unit: putBack(record, "unit", current.unit, text),
          calculation: putBack(
            record,
            "calculation",
            current.calculation,
            calculationOf,
          ),
          lookupVia: putBack(record, "lookupVia", current.lookupVia, text),
          lookupShows: putBack(
            record,
            "lookupShows",
            current.lookupShows,
            text,
          ),
        },
        { undoing: true },
      );
      await checkColumnFits(transaction, current, wanted);
      await transaction
        .update(fields)
        .set({
          name: wanted.name,
          listId: wanted.listId,
          visibility: wanted.visibility,
          multiple: wanted.multiple,
          unit: wanted.unit,
          linkedTable: wanted.linkedTable,
          lookupVia: wanted.lookupVia,
          calculation: wanted.calculation,
          lookupShows: wanted.lookupShows,
        })
        .where(eq(fields.id, record.id));
    },
    remove: async (transaction, id, { actor }) => {
      for (const column of await readColumnsById(transaction, [id])) {
        await refuseRemovingFollowed(transaction, actor, column);
      }
      await transaction.delete(fields).where(eq(fields.id, id));
    },
  },
  "private-row": {
    recreate: async (transaction, record) => {
      const pageId = text(record.old.get("pageId"));
      await transaction.insert(privateRows).values({
        id: record.id,
        pageId,
        position: await placeFor(
          transaction,
          privateRows,
          eq(privateRows.pageId, pageId),
          Number(record.old.get("position")),
        ),
      });
      await insertValues(transaction, valuesBefore(record));
    },
    restore: async (transaction, record) => {
      for (const [field, value] of record.old) {
        // A changed row records only its values.
        const fieldId = fieldOfValue(field) as string;
        await writeValues(
          transaction,
          record.id,
          fieldId,
          value,
          "private-row",
        );
      }
    },
    remove: async (transaction, id) => {
      await transaction.delete(privateRows).where(eq(privateRows.id, id));
    },
  },
};

const undoerOf = (record: Undone) =>
  undoers[record.recordType as PrivateRecordKind];

const recordedText = sql`coalesce(${changes.newValue}, ${changes.oldValue}) #>> '{}'`;

// The columns whose values the change set changed.
const valueColumnsOf = (rows: readonly StoredChange[]) => [
  ...new Set(rows.flatMap(({ field }) => fieldOfValue(field) ?? [])),
];

// The pages a change set's records are on, as the history recorded them, in the order they are
// locked.
async function pagesOf(
  transaction: Transaction,
  records: readonly Undone[],
): Promise<string[]> {
  const pages = records
    .filter(({ recordType }) => recordType === "private-page")
    .map(({ id }) => id);
  const recorded = await transaction
    .selectDistinct({ pageId: sql<string>`${recordedText}` })
    .from(changes)
    .where(
      and(
        inArray(changes.recordType, ["private-column", "private-row"]),
        eq(changes.field, "pageId"),
        inArray(
          changes.recordId,
          records.map(({ id }) => id),
        ),
      ),
    );
  return [
    ...new Set([...pages, ...recorded.map(({ pageId }) => pageId)]),
  ].sort();
}

// Waits for every change to the pages the undo changes, so one saved at the same moment either
// finishes first, and is then seen as a change since, or waits for the undo. Putting back or taking
// away a page, or its place, waits for the order of the actor's pages first, as moving one does.
async function lockPages(
  transaction: Transaction,
  actor: Actor,
  records: readonly Undone[],
): Promise<void> {
  if (
    records.some(
      ({ recordType, action, old }) =>
        recordType === "private-page" &&
        (action !== "changed" || old.has("position")),
    )
  ) {
    await lockPageOrder(transaction, actor);
  }
  await transaction
    .select({ id: privatePages.id })
    .from(privatePages)
    .where(inArray(privatePages.id, await pagesOf(transaction, records)))
    .orderBy(asc(privatePages.id))
    .for("update");
}

// Refuses an undo once anything it puts back or takes away has changed since: the records it
// changed, the columns whose values it puts back, and what has been added since to a page or a
// column it takes away.
async function refuseChangedSince(
  transaction: Transaction,
  rows: readonly StoredChange[],
  records: readonly Undone[],
): Promise<void> {
  const added = (kind: PrivateRecordKind) =>
    records
      .filter(
        ({ recordType, action }) => recordType === kind && action === "created",
      )
      .map(({ id }) => id);
  const [later] = await transaction
    .select({ id: changes.id })
    .from(changes)
    .where(
      and(
        gt(changes.id, Math.max(...rows.map(({ id }) => id))),
        inArray(changes.recordType, [...privateRecordKinds]),
        or(
          inArray(
            changes.recordId,
            records.map(({ id }) => id),
          ),
          and(
            eq(changes.field, "pageId"),
            inArray(recordedText, added("private-page")),
          ),
          inArray(changes.field, added("private-column").map(valueField)),
          and(
            eq(changes.recordType, "private-column"),
            inArray(changes.recordId, valueColumnsOf(rows)),
          ),
        ),
      ),
    )
    .limit(1);
  if (later !== undefined) throw new ConflictError(changedSince);
}

// Undoes a change set that changed private pages, their columns or rows, once the actor may.
export async function undoPrivateChanges(
  transaction: Transaction,
  actor: Actor,
  made: readonly StoredChange[],
): Promise<string | null> {
  // A column the undo takes away is judged by the table recorded with it, as it's gone by the end.
  const unseen = new Set(
    made
      .filter(
        ({ tier, field, oldValue, newValue }) =>
          !seesClass(actor.permissions, storedTier(tier)) ||
          (field === "linkedTable" &&
            !seesLinksTo(actor, newValue ?? oldValue)),
      )
      .map(({ recordId }) => recordId),
  );
  const changed = recordsOf(made);
  // Only a page's lookups and calculated columns taken off hidden with a column they follow, by this
  // change set, may be unseen; they are put back hidden with it.
  const columnsRemoved = changed.filter(
    (record) =>
      record.recordType === "private-column" && record.action === "deleted",
  );
  const removedIds = new Set(columnsRemoved.map(({ id }) => id));
  const keptHidden = new Set(
    columnsRemoved
      .filter(
        (record) =>
          unseen.has(record.id) &&
          followedBy(record).some((id) => removedIds.has(id)),
      )
      .map(({ id }) => id),
  );
  if (unseen.size > keptHidden.size) throw new ForbiddenError();
  const putting = { actor, keptHidden };
  await lockPages(transaction, actor, changed);
  await refuseChangedSince(transaction, made, changed);
  const rows = await withoutGoneFiles(
    transaction,
    await withoutGoneLinks(transaction, made),
  );
  const records = recordsOf(rows);
  const ascending = inputsFirst(records);
  const recreated = ascending.filter(({ action }) => action === "deleted");
  for (const record of recreated) {
    await undoerOf(record).recreate(transaction, record, putting);
  }
  if (recreated.length > 0) {
    const ofKind = (kind: PrivateRecordKind) =>
      recreated.filter(({ recordType }) => recordType === kind);
    await refusePastCaps(transaction, actor, {
      pages: ofKind("private-page").length > 0,
      columnsOn: await pagesOf(transaction, ofKind("private-column")),
      rowsOn: await pagesOf(transaction, ofKind("private-row")),
    });
  }
  for (const record of ascending.filter(({ action }) => action === "changed")) {
    await undoerOf(record).restore(transaction, record, putting);
  }
  for (const record of ascending
    .filter(({ action }) => action === "created")
    .reverse()) {
    await undoerOf(record).remove(transaction, record.id, putting);
  }
  // The columns put back, but for lookups kept hidden, and those whose values are, as they are now,
  // seen by the actor, refused as a change made in an unseen class is.
  const columns = await readColumnsById(transaction, [
    ...records
      .filter(({ recordType }) => recordType === "private-column")
      .map(({ id }) => id),
    ...valueColumnsOf(rows),
  ]);
  if (
    columns.some(
      (column) =>
        !keptHidden.has(column.id) && !seesPrivateColumn(actor, column),
    )
  ) {
    throw new ForbiddenError();
  }
  // A change whose links to put back are all gone changes nothing.
  return recordChanges(
    transaction,
    actor,
    reversed(rows).filter(
      ({ oldValue, newValue }) => !sameValue(oldValue, newValue),
    ),
  );
}
