// SPDX-License-Identifier: Apache-2.0

// What the column dialog needs to know of where a column is: what its columns may be, and how they
// are saved.

import {
  canBeRequiredOn,
  canChangeOverTimeOn,
  type ColumnTable,
  columnTablePolicies,
  type Field,
  type FieldRequest,
  type FieldType,
  firstLinkedTables,
  type LinkedTable,
  type Tier,
} from "@fathom/shared";
import {
  createField,
  deleteField,
  type SavedField,
  updateField,
} from "./column-requests.ts";
import { moveColumnClass } from "./data-classes.ts";
import type { Change } from "./saving.ts";

export interface ColumnPlace<Data = never> {
  generalOnly: boolean;
  // Whether a choice column may make a new list with it.
  newLists: boolean;
  // The table a new Record column links to until another is chosen; none where columns link to none.
  firstLinked: LinkedTable | undefined;
  offers: (type: FieldType) => boolean;
  canBeRequired: (type: FieldType) => boolean;
  canChangeOverTime: (type: FieldType) => boolean;
  add: (request: FieldRequest) => Promise<SavedField>;
  change: (id: string, request: FieldRequest) => Promise<SavedField>;
  moveClass: (field: Field, to: Tier) => Promise<string | null>;
  remove: (field: Field) => ReturnType<Change<Data>["save"]>;
  // Whether nothing here waits as a draft, so removing a column asks first, and moving one to another
  // class can be undone.
  savesAtOnce: boolean;
  // The column that can't be removed, as it names each row.
  kept?: string | undefined;
}

export function tablePlace(table: ColumnTable): ColumnPlace {
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  const { generalOnly, newLists } = columnTablePolicies[table];
  return {
    generalOnly,
    newLists,
    // eslint-disable-next-line security/detect-object-injection
    firstLinked: firstLinkedTables[table],
    offers: () => true,
    canBeRequired: (type) => canBeRequiredOn(table, type),
    canChangeOverTime: (type) => canChangeOverTimeOn(table, type),
    add: (request) => createField(request, table),
    change: (id, request) => updateField(id, request, table),
    moveClass: (field, to) => moveColumnClass(field.id, to),
    remove: (field) => deleteField(field.id, table),
    savesAtOnce: false,
  };
}
