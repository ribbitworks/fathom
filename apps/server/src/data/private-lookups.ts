// SPDX-License-Identifier: Apache-2.0

// The checks on a private page's lookups and calculated columns, and the columns they follow. Part of
// the data access layer.

import {
  type ClassAccess,
  type DataClasses,
  isAddedColumnId,
  isCalculatedType,
  linkedTableSchema,
} from "@fathom/shared";
import { fields } from "@fathom/db";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import {
  columnsFollowed,
  refuseClassGap,
  refuseLooserThan,
  refuseRemovingUsed,
  refuseBringingBackLoop,
  refuseUnusableColumns,
  refuseWorkingFromItself,
  shownTiers,
} from "./calculated-columns.ts";
import type { Transaction } from "./changes.ts";
import {
  type ColumnsState,
  fieldRecord,
  readColumnsState,
} from "./column-state.ts";
import { readPageColumnOrder } from "./column-order.ts";
import { seesPrivateColumn } from "./column-types.ts";
import { readDataClasses } from "./data-classes.ts";
import type { Recorded } from "./draft-records.ts";
import { chooseShown, withLookupTable } from "./lookup-columns.ts";
import {
  type ColumnInfo,
  type FieldRow,
  privateTable,
  readPageColumns,
} from "./values.ts";

export const chooseRecordColumnOnPage = "Choose a Record column on this page.";

// A page's column as asked for, a lookup taking the table of the Record column it follows, checked
// as on any table, and against what its maker sees; a calculated column works out from the page's
// own columns alone.
export function checkedPageField(
  state: ColumnsState,
  id: string,
  asked: Recorded,
  options: {
    viaOnPage: boolean;
    pageColumnIds: ReadonlySet<string>;
    access: ClassAccess;
    dataClasses: DataClasses;
    // The page's columns following this column that its maker no longer sees.
    hiddenUsers: ReadonlySet<string>;
    keptHidden: boolean;
    // Whether Undo is putting it back, so a refusal is a conflict with what has changed since.
    undoing?: boolean;
  },
): Recorded {
  const refusal = (message: string) =>
    options.undoing === true
      ? new ConflictError(message)
      : new BadRequestError(message);
  const field = withLookupTable(state, asked);
  if (field.type === "lookup") {
    if (!options.viaOnPage) throw refusal(chooseRecordColumnOnPage);
    // Put back as it was taken away, it is read at the class of the column it shows, so only what
    // its maker sees is checked: never whether that column is still there, or its class.
    if (options.keptHidden) {
      refuseLooserThan(
        state,
        field,
        String(field.lookupVia),
        options.dataClasses,
      );
      return field;
    }
    const shows = field.lookupShows;
    // A page shows only what is live, never what a draft would make.
    if (
      typeof shows !== "string" ||
      (isAddedColumnId(shows) && !state.fields.has(shows))
    ) {
      throw refusal(chooseShown);
    }
    refuseUnusableColumns(state, field, refusal);
    const seen = shownTiers(state, field, shows, options.dataClasses).every(
      (tier) =>
        seesPrivateColumn(options.access, {
          tier,
          linkedTable: field.linkedTable,
        }),
    );
    if (!seen) throw refusal(chooseShown);
  }
  if (isCalculatedType(String(field.type))) {
    const page = pageOnly(state, options.pageColumnIds);
    refuseUnusableColumns(page, field, refusal);
    if (options.undoing === true)
      refuseBringingBackLoop(page, id, field, "remove");
    else refuseWorkingFromItself(page, id, field);
  }
  refuseClassGap(state, id, field, options.dataClasses, options.hiddenUsers);
  return field;
}

// The lookups and calculated columns among a page's columns following one of them that its maker
// no longer sees.
const hiddenAmong = (
  pageColumns: readonly ColumnInfo[],
  actor: Actor,
  id: string,
): ColumnInfo[] =>
  pageColumns.filter(
    (other) =>
      columnsFollowed(fieldRecord(other)).includes(id) &&
      !seesPrivateColumn(actor, other),
  );

// The lookups and calculated columns following one of a page's columns that its maker no longer sees,
// and those following them in turn, which are hidden too, as a column's class is at least as strict
// as those it follows.
async function hiddenFollowersOf(
  transaction: Transaction,
  actor: Actor,
  column: Pick<FieldRow, "id" | "pageId">,
): Promise<ColumnInfo[]> {
  const pageColumns = await readPageColumns(transaction, String(column.pageId));
  const found = new Map<string, ColumnInfo>();
  const waiting = [column.id];
  for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
    for (const hidden of hiddenAmong(pageColumns, actor, id)) {
      if (found.has(hidden.id)) continue;
      found.set(hidden.id, hidden);
      waiting.push(hidden.id);
    }
  }
  return [...found.values()];
}

const idsOf = (columns: readonly ColumnInfo[]) =>
  new Set(columns.map(({ id }) => id));

// The columns state without other pages' columns, as live, since a page shows no drafts. The shared
// tables' columns stay, so a page's lookup finds the column it shows.
const pageOnly = (
  state: ColumnsState,
  pageColumnIds: ReadonlySet<string>,
): ColumnsState => ({
  ...state,
  fields: new Map(
    [...state.fields].filter(
      ([id, field]) =>
        field.tableName !== privateTable || pageColumnIds.has(id),
    ),
  ),
  fieldDrafts: new Map(),
});

// A page's column as asked for, checked by checkedPageField. No column follows one being added, or
// put back, yet, so then only a lookup, a calculated column, or a Record column a lookup may follow
// is checked.
export async function checkedPageColumn(
  transaction: Transaction,
  actor: Actor,
  pageId: string,
  row: FieldRow,
  { adding = false, keptHidden = false, undoing = false } = {},
): Promise<FieldRow> {
  const checked =
    row.type === "lookup" ||
    row.type === "record" ||
    isCalculatedType(row.type);
  if (adding && !checked) return row;
  const pageColumns = await readPageColumns(transaction, pageId);
  const { linkedTable } = checkedPageField(
    await readColumnsState(transaction),
    row.id,
    fieldRecord(row),
    {
      viaOnPage: pageColumns.some(
        ({ id, type }) => id === row.lookupVia && type === "record",
      ),
      pageColumnIds: idsOf(pageColumns),
      access: actor,
      dataClasses: await readDataClasses(transaction),
      hiddenUsers: idsOf(hiddenAmong(pageColumns, actor, row.id)),
      keptHidden,
      undoing,
    },
  );
  return {
    ...row,
    linkedTable: linkedTableSchema.nullable().parse(linkedTable),
  };
}

// Takes off, before a page's column is removed, the lookups and calculated columns following it that
// its maker can neither see nor change, and gives them, so their removal is recorded with it.
export async function takeOffHiddenFollowers(
  transaction: Transaction,
  actor: Actor,
  column: ColumnInfo,
): Promise<ColumnInfo[]> {
  const hidden = await hiddenFollowersOf(transaction, actor, column);
  if (hidden.length > 0) {
    await transaction
      .delete(fields)
      .where(inArray(fields.id, [...idsOf(hidden)]));
  }
  return hidden;
}

// Refuses removing a page's column while a lookup or calculated column on the page follows it.
export async function refuseRemovingFollowed(
  transaction: Transaction,
  actor: Actor,
  column: Pick<ColumnInfo, "id" | "name" | "pageId">,
): Promise<void> {
  const pageId = String(column.pageId);
  refuseRemovingUsed(
    await readColumnsState(transaction),
    column.id,
    column.name,
    {
      hiddenUsers: idsOf(await hiddenFollowersOf(transaction, actor, column)),
      order: await readPageColumnOrder(
        transaction,
        pageId,
        (await readPageColumns(transaction, pageId)).map(({ id }) => id),
      ),
    },
  );
}
