// SPDX-License-Identifier: Apache-2.0

// The checks on a private page's lookups and the Record columns they follow. Part of the data access
// layer.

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
import { BadRequestError } from "../errors.ts";
import {
  refuseClassGap,
  refuseLooserThan,
  refuseRemovingUsed,
  refuseUnusableColumns,
  shownTiers,
} from "./calculated-columns.ts";
import type { Transaction } from "./changes.ts";
import {
  type ColumnsState,
  fieldRecord,
  readColumnsState,
} from "./column-state.ts";
import { seesPrivateColumn } from "./column-types.ts";
import { readDataClasses } from "./data-classes.ts";
import type { Recorded } from "./draft-records.ts";
import { chooseShown, withLookupTable } from "./lookup-columns.ts";
import { type ColumnInfo, type FieldRow, readPageColumns } from "./values.ts";

export const chooseRecordColumnOnPage = "Choose a Record column on this page";

// A page's column as asked for, a lookup taking the table of the Record column it follows, checked
// as on any table, and against what its maker sees; a calculated column works out from the page's
// own columns alone.
export function checkedPageField(
  state: ColumnsState,
  id: string,
  asked: Recorded,
  options: {
    viaOnPage: boolean;
    onPage: ReadonlySet<string>;
    access: ClassAccess;
    dataClasses: DataClasses;
    // The page's lookups following this column that its maker no longer sees.
    hiddenUsers: ReadonlySet<string>;
    keptHidden: boolean;
  },
): Recorded {
  const field = withLookupTable(state, asked);
  if (field.type === "lookup") {
    if (!options.viaOnPage) throw new BadRequestError(chooseRecordColumnOnPage);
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
      throw new BadRequestError(chooseShown);
    }
    refuseUnusableColumns(state, field);
    const seen = shownTiers(state, field, shows, options.dataClasses).every(
      (tier) =>
        seesPrivateColumn(options.access, {
          tier,
          linkedTable: field.linkedTable,
        }),
    );
    if (!seen) throw new BadRequestError(chooseShown);
  }
  if (isCalculatedType(String(field.type))) {
    refuseUnusableColumns(pageOnly(state, options.onPage), field);
  }
  refuseClassGap(state, id, field, options.dataClasses, options.hiddenUsers);
  return field;
}

// The lookups on a page following its Record column that its maker no longer sees.
async function hiddenFollowersOf(
  transaction: Transaction,
  actor: Actor,
  column: Pick<FieldRow, "id" | "pageId" | "type">,
): Promise<ColumnInfo[]> {
  if (column.type !== "record") return [];
  return (await readPageColumns(transaction, String(column.pageId))).filter(
    (other) =>
      other.type === "lookup" &&
      other.lookupVia === column.id &&
      !seesPrivateColumn(actor, other),
  );
}

const idsOf = (columns: readonly ColumnInfo[]) =>
  new Set(columns.map(({ id }) => id));

// The columns state with only a page's own columns, which are never drafted.
const pageOnly = (
  state: ColumnsState,
  onPage: ReadonlySet<string>,
): ColumnsState => ({
  ...state,
  fields: new Map([...state.fields].filter(([id]) => onPage.has(id))),
  fieldDrafts: new Map(),
});

// A page's column as asked for, checked by checkedPageField.
export async function checkedPageColumn(
  transaction: Transaction,
  actor: Actor,
  pageId: string,
  row: FieldRow,
  keptHidden = false,
): Promise<FieldRow> {
  const pageColumns = await readPageColumns(transaction, pageId);
  const { linkedTable } = checkedPageField(
    await readColumnsState(transaction),
    row.id,
    fieldRecord(row),
    {
      viaOnPage: pageColumns.some(
        ({ id, type }) => id === row.lookupVia && type === "record",
      ),
      onPage: idsOf(pageColumns),
      access: actor,
      dataClasses: await readDataClasses(transaction),
      hiddenUsers: idsOf(await hiddenFollowersOf(transaction, actor, row)),
      keptHidden,
    },
  );
  return {
    ...row,
    linkedTable: linkedTableSchema.nullable().parse(linkedTable),
  };
}

// Takes off, before its Record column is removed, the lookups on a page following it that its maker
// can neither see nor change, and gives them, so their removal is recorded with it.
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
  column: Pick<ColumnInfo, "id" | "name" | "pageId" | "type">,
): Promise<void> {
  refuseRemovingUsed(
    await readColumnsState(transaction),
    column.id,
    column.name,
    idsOf(await hiddenFollowersOf(transaction, actor, column)),
  );
}
