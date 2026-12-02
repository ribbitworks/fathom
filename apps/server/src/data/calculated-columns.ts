// SPDX-License-Identifier: Apache-2.0

// The columns a calculated column works out from: each a Date or Duration column on its own table,
// and none removed while a calculated column uses it. Part of the data access layer.

import {
  type ColumnTable,
  columnsUsed,
  type DaySource,
  type LengthSource,
} from "@fathom/shared";
import { BadRequestError, ConflictError } from "../errors.ts";
import { type ColumnsState, draftedField, isOnTable } from "./column-state.ts";
import { typeOf } from "./column-types.ts";
import type { Recorded } from "./draft-records.ts";

const calculationOf = (field: Recorded) =>
  typeOf(field).settings(field).calculation;

// Refuses a calculation whose Start, End or Add names a column that isn't a Date column, or a
// Duration column for Add, on the calculated column's own table, as its drafts make the table.
export function refuseUnusableColumns(
  state: ColumnsState,
  field: Recorded,
): void {
  const calculation = calculationOf(field);
  if (calculation === null) return;
  const needs = (
    source: DaySource | LengthSource,
    type: "date" | "duration",
    problem: string,
  ) => {
    if (!("column" in source)) return;
    const used = draftedField(state, source.column);
    const onTable = isOnTable(
      state,
      source.column,
      field.tableName as ColumnTable,
    );
    if (used?.type !== type || !onTable) throw new BadRequestError(problem);
  };
  needs(calculation.start, "date", "Start needs to be a Date column");
  if ("add" in calculation) {
    needs(calculation.add, "duration", "Add needs to be a Duration column");
  } else {
    needs(calculation.end, "date", "End needs to be a Date column");
  }
}

// Refuses removing a column, or discarding one drafted to be added, while a calculated column, as
// its draft makes it, works out from it.
export function refuseRemovingUsed(
  state: ColumnsState,
  id: string,
  name: unknown,
): void {
  const ids = new Set([...state.fields.keys(), ...state.fieldDrafts.keys()]);
  for (const other of ids) {
    const field = draftedField(state, other);
    const calculation = field === undefined ? null : calculationOf(field);
    if (calculation !== null && columnsUsed(calculation).includes(id)) {
      const user = String(field?.name);
      throw new ConflictError(
        `${user} works out from ${String(name)}, so change or delete ${user} first`,
      );
    }
  }
}
