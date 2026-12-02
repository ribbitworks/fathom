// SPDX-License-Identifier: Apache-2.0

// The columns a calculated column works out from, and the classes they keep it in. Part of the
// data access layer.

import {
  builtInDayOf,
  type ClassifiedField,
  type ColumnTable,
  classifiedFieldNames,
  classNames,
  columnsUsed,
  type DataClasses,
  type DaySource,
  isBuiltInDay,
  type LengthSource,
  type Tier,
} from "@fathom/shared";
import { mostSensitive } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import {
  type ColumnsState,
  columnTier,
  draftedField,
  isOnTable,
  readColumnsState,
} from "./column-state.ts";
import { typeOf } from "./column-types.ts";
import { lockDrafts } from "./drafts.ts";
import type { Recorded } from "./draft-records.ts";

const calculationOf = (field: Recorded) =>
  typeOf(field).settings(field).calculation;

const uses = (field: Recorded | undefined, id: string) => {
  const calculation = field === undefined ? null : calculationOf(field);
  return calculation !== null && columnsUsed(calculation).includes(id);
};

// Each calculated column, as it is live and as its draft makes it, that works out from a column.
function usersOf(state: ColumnsState, id: string): Recorded[] {
  const ids = new Set([...state.fields.keys(), ...state.fieldDrafts.keys()]);
  return [...ids].flatMap((other) =>
    [state.fields.get(other), draftedField(state, other)].filter(
      (version): version is Recorded => uses(version, id),
    ),
  );
}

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
    // People's own dates are offered on People alone, and only as a day.
    if (isBuiltInDay(source.column)) {
      if (type !== "date" || field.tableName !== "people") {
        throw new BadRequestError(problem);
      }
      return;
    }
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

// Refuses removing a column, or discarding one drafted to be added, while a calculated column, live
// or as its draft makes it, works out from it.
export function refuseRemovingUsed(
  state: ColumnsState,
  id: string,
  name: unknown,
): void {
  const [user] = usersOf(state, id);
  if (user !== undefined) {
    const called = String(user.name);
    throw new ConflictError(
      `${called} works out from ${String(name)}, so change or remove ${called} first`,
    );
  }
}

// Refuses approving a calculated column while a column it uses isn't live, nor approved with it.
export function refuseUnapprovedInputs(
  state: ColumnsState,
  field: Recorded,
  approvedWith: readonly string[],
): void {
  const calculation = calculationOf(field);
  for (const id of calculation === null ? [] : columnsUsed(calculation)) {
    // People's own dates are always there.
    if (isBuiltInDay(id)) continue;
    if (!state.fields.has(id) && !approvedWith.includes(id)) {
      // The column exists as a draft, as refuseUnusableColumns has checked.
      const name = String(draftedField(state, id)?.name);
      throw new ConflictError(
        `${String(field.name)} works out from ${name}, which isn't approved yet, so approve ${name} first or with it`,
      );
    }
  }
}

const looser = (one: Tier, other: Tier) => mostSensitive([one, other]) !== one;

// The refusals of a class gap: a calculated column looser than an input, or an input moved past a
// calculated column that works out from it.
const needsStricter = (input: string, tier: Tier, field: unknown) =>
  new BadRequestError(
    // The class is always one of the fixed classes.
    // eslint-disable-next-line security/detect-object-injection
    `${input} is ${classNames[tier]}, so ${String(field)} needs that class or a stricter one`,
  );

function refuseLooserUser(
  state: ColumnsState,
  id: string,
  input: string,
  to: Tier,
) {
  const user = usersOf(state, id).find((version) =>
    looser(columnTier(state, version), to),
  );
  if (user !== undefined) {
    throw new ConflictError(
      `${String(user.name)} works out from ${input}, so give ${String(user.name)} that class first`,
    );
  }
}

// A calculation's input by name and class: People's own date as the Data classes page names it, or
// the column as its drafts make it; none for a column gone.
function inputOf(state: ColumnsState, used: string, dataClasses: DataClasses) {
  if (isBuiltInDay(used)) {
    const { detail, tier } = builtInDayOf(used, dataClasses);
    return { name: detail, tier };
  }
  const version = draftedField(state, used);
  return (
    version && { name: String(version.name), tier: columnTier(state, version) }
  );
}

// Refuses a column's class where a calculated column would show values of a stricter class than
// its own: one of the column's own inputs, People's own dates among them, or the column itself,
// used by a calculated column.
export function refuseClassGap(
  state: ColumnsState,
  id: string,
  field: Recorded,
  dataClasses: DataClasses,
): void {
  const tier = columnTier(state, field);
  const calculation = calculationOf(field);
  for (const used of calculation === null ? [] : columnsUsed(calculation)) {
    const input = inputOf(state, used, dataClasses);
    if (input !== undefined && looser(tier, input.tier)) {
      throw needsStricter(input.name, input.tier, field.name);
    }
  }
  refuseLooserUser(state, id, String(field.name), tier);
}

// Refuses moving one of People's own dates to a class stricter than a calculated column that works
// out from it, which would then show its values to readers who can't see them. Drafting and
// approving columns take the drafts' lock, so neither passes beside the move.
export async function refuseBuiltInDayClass(
  transaction: Transaction,
  key: ClassifiedField,
  to: Tier,
  viewer: string,
): Promise<void> {
  if (!isBuiltInDay(key)) return;
  await lockDrafts(transaction);
  // The mover's own unpublished drafts among them; another editor's are checked once approved.
  const state = await readColumnsState(transaction, viewer);
  // The key is always one of the fixed dates.
  // eslint-disable-next-line security/detect-object-injection
  refuseLooserUser(state, key, classifiedFieldNames[key], to);
}
