// SPDX-License-Identifier: Apache-2.0

// A private page's columns in the shared column dialog, each change saved at once.

import {
  type Field,
  type FieldRequest,
  type LinkedTable,
  type PrivatePage,
  privateColumnSchema,
} from "@fathom/shared";
import type { WithColumns } from "./column-editing.tsx";
import type { ColumnPlace } from "./column-places.ts";
import {
  addPrivateColumn,
  changePrivateColumn,
  pageSaved,
  removePrivateColumn,
  type SavedPage,
} from "./private-pages.ts";
import { privateField, privateFields } from "./private-table.ts";

export const newPageColumnId = "page-new-column";

// The column a save answered with, found among the page's as it now is.
function savedColumn({ page, changeSetId }: SavedPage, id?: string) {
  const column =
    id === undefined
      ? // Columns are read in the order added, so the column added is the last.
        page.columns.at(-1)
      : page.columns.find((one) => one.id === id);
  if (column === undefined) throw new Error("The saved column wasn't answered");
  return { field: privateField(column, page.firstFieldId), changeSetId };
}

// A column's settings as a request asks for them, in another class.
const inClass = (
  { name, type, linkedTable, multiple, unit, calculation }: Field,
  visibility: NonNullable<Field["visibility"]>,
): FieldRequest => ({
  name,
  type,
  visibility,
  ...(linkedTable ? { linkedTable } : {}),
  multiple,
  required: false,
  ...(unit ? { unit } : {}),
  ...(calculation ? { calculation } : {}),
});

export const pagePlace = (
  // The page, and the column its table names each row by.
  { id, nameColumn }: { id: string; nameColumn: string },
  // The tables the role's Record columns may link to, a new one starting on the first.
  linkable: readonly LinkedTable[],
): ColumnPlace<PrivatePage> => ({
  generalOnly: false,
  newLists: false,
  firstLinked: linkable[0],
  offers: () => true,
  // A page has no cycles, months or Effort of its own, only the columns added to it.
  team: { spans: [], effort: undefined },
  // Only the column naming each row is required, and always.
  canBeRequired: () => false,
  canChangeOverTime: () => false,
  add: async (request) => savedColumn(await addPrivateColumn(id, request)),
  change: async (columnId, request) =>
    savedColumn(await changePrivateColumn(id, columnId, request), columnId),
  moveClass: async (field, to) =>
    (await changePrivateColumn(id, field.id, inClass(field, to))).changeSetId,
  remove: async (field) => pageSaved(await removePrivateColumn(id, field.id)),
  savesAtOnce: true,
  kept: nameColumn,
});

// A page with its columns changed, as the dialog changes any table's.
export const withPageColumns: WithColumns<PrivatePage> = (page, change) => {
  const { fields } = change({
    fields: privateFields(page),
    order: page.columns.map(({ id }) => id),
  });
  return fields === undefined
    ? page
    : {
        ...page,
        columns: fields.map((field) => privateColumnSchema.parse(field)),
      };
};
