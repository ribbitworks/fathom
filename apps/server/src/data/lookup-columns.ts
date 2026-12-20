// SPDX-License-Identifier: Apache-2.0

// What a lookup column follows and shows, checked against the columns as drafts make them. Part of
// the data access layer.

import {
  addedColumnsOfLinked,
  type ColumnTable,
  isAddedColumnId,
  linkedTableSchema,
  lookupShowable,
} from "@fathom/shared";
import { BadRequestError } from "../errors.ts";
import {
  type ColumnsState,
  draftedField,
  type Hidden,
  isOnTable,
} from "./column-state.ts";
import { typeOf } from "./column-types.ts";
import type { Recorded } from "./draft-records.ts";

export const chooseRecordColumn = "Choose a Record column on this table.";
export const chooseShown = "Choose a column of the table it links to.";

// The Record column a lookup follows, as its drafts make it, if it is one on the lookup's table.
function viaOf(state: ColumnsState, field: Recorded): Recorded | undefined {
  const { lookupVia } = typeOf(field).settings(field);
  if (lookupVia === null) return undefined;
  const via = draftedField(state, lookupVia);
  return via?.type === "record" &&
    isOnTable(state, lookupVia, field.tableName as ColumnTable)
    ? via
    : undefined;
}

// A lookup as asked for, keeping the table its Record column links to, so it is seen as that
// column is; any other column as it is.
export function withLookupTable(
  state: ColumnsState,
  field: Recorded,
): Recorded {
  if (field.type !== "lookup") return field;
  return { ...field, linkedTable: viaOf(state, field)?.linkedTable ?? null };
}

// Refuses a lookup that doesn't follow a Record column on its own table, or that shows anything but
// a built-in column, or an added column other than a lookup or a Record column, of the table that
// column links to. A lookup goes one hop, and its class and linked table cover only the column it
// shows, not a table that column links to in turn.
export function refuseUnusableLookup(
  state: ColumnsState,
  field: Recorded,
  refusal: (message: string) => Error = (message) =>
    new BadRequestError(message),
  // The columns its editor doesn't see, which are not there for them to show.
  hidden?: Hidden,
): void {
  const { lookupShows } = typeOf(field).settings(field);
  if (lookupShows === null) return;
  const via = viaOf(state, field);
  if (via === undefined) throw refusal(chooseRecordColumn);
  const linked = linkedTableSchema.parse(via.linkedTable);
  if (!isAddedColumnId(lookupShows)) {
    // eslint-disable-next-line security/detect-object-injection -- one of the fixed linked tables
    if (!lookupShowable[linked].has(lookupShows)) {
      throw refusal(chooseShown);
    }
    return;
  }
  const shown = draftedField(state, lookupShows);
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed linked tables
  const holder = addedColumnsOfLinked[linked];
  if (
    shown === undefined ||
    hidden?.has(lookupShows) === true ||
    holder === null ||
    !isOnTable(state, lookupShows, holder) ||
    shown.type === "lookup" ||
    shown.type === "record"
  ) {
    throw refusal(chooseShown);
  }
}
