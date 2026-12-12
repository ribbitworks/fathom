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
  hasPlannedEffort,
  planColumnNames,
  planSpanColumns,
  spanColumnsOf,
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
import type { TeamPlace } from "./team-fields.tsx";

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
  // Where a team size or end date may be added: what the table offers one of its own. Only the plan's
  // tables, whose pages have the planning settings, offer them.
  team?: TeamPlace | undefined;
}

const teamTables: ReadonlySet<ColumnTable> = new Set([
  "features",
  "activities",
  "projects",
  "proposals",
]);

const cycleColumns: ReadonlySet<string> = new Set([
  "startCycle",
  "targetCycle",
]);

// The table's own cycles and months, and its own Effort, a team size or end date may work from.
const teamPlaceOf = (table: ColumnTable): TeamPlace => ({
  spans: planSpanColumns
    .filter((key) => spanColumnsOf(table).includes(key))
    .map((key) => ({
      value: key,
      // eslint-disable-next-line security/detect-object-injection -- one of the plan's own columns
      label: planColumnNames[key],
      group: cycleColumns.has(key) ? "Cycle columns" : "Month columns",
    })),
  effort: hasPlannedEffort(table)
    ? { value: "estimateHours", label: planColumnNames.estimateHours }
    : undefined,
});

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
    team: teamTables.has(table) ? teamPlaceOf(table) : undefined,
  };
}
