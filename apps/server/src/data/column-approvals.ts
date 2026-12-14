// SPDX-License-Identifier: Apache-2.0

// Approving and rejecting drafts of the tables' columns, run by approvals.ts in one change set with
// the lists and people decided with them.

import { fields, lists } from "@fathom/db";
import {
  addedColumnsRefusal,
  columnTableOf,
  type DraftsRequest,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { type Actor, seesSensitivity, storedTier } from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import type { Change, Transaction } from "./changes.ts";
import {
  refuseSensitivePlanColumn,
  columnChangeTier,
  columnRow,
  type ColumnsState,
  draftedField,
  hiddenColumns,
  readColumnsState,
  seesLinksOf,
} from "./column-state.ts";
import { columnMoved } from "./column-drafts.ts";
import { appendColumn } from "./column-order.ts";
import { readDataClasses, recordAddedClass } from "./data-classes.ts";
import { deleteDrafts } from "./drafts.ts";
import { rejectedIn } from "./rejected-drafts.ts";
import {
  type Draft,
  draftUnseen,
  refuseRejected,
  rejectionChange,
} from "./draft-records.ts";
import { draftsUse } from "./drafted-values.ts";
import {
  refuseClassGap,
  refuseRemovingUsed,
  refuseUnapprovedInputs,
  refuseUnusableColumns,
  refuseWorkingFromItself,
} from "./calculated-columns.ts";
import { withLookupTable } from "./lookup-columns.ts";
import { checkValuesFit, deleteLiveField, fieldChanges } from "./fields.ts";

export type ColumnSelection = Pick<DraftsRequest, "columns">;

const gone = "One of these drafts no longer exists; refresh to see the latest";

export const asksForColumns = (asked: ColumnSelection) =>
  asked.columns.length > 0;

// Reads the columns with the drafts asked for, refusing drafts that do not exist, and columns whose
// values the actor may not see, live or drafted.
async function stateWithDrafts(
  transaction: Transaction,
  actor: Actor,
  asked: ColumnSelection,
) {
  const state = await readColumnsState(transaction);
  // A column linking to a table the actor doesn't see is not there for them.
  if (
    asked.columns.some(
      (id) => !state.fieldDrafts.has(id) || !seesLinksOf(state, actor, id),
    )
  ) {
    throw new NotFoundError(gone);
  }
  for (const id of asked.columns) {
    if (
      !seesSensitivity(
        actor,
        columnChangeTier(state, [
          state.fields.get(id),
          draftedField(state, id),
        ]),
      )
    ) {
      throw new ForbiddenError(draftUnseen("is of a column whose details"));
    }
  }
  return state;
}

// Approves the drafts of columns asked for, applying them to the live columns, and returns the
// changes made, for approvals.ts to record.
export async function approveColumnDrafts(
  transaction: Transaction,
  actor: Actor,
  asked: ColumnSelection,
): Promise<Change[]> {
  const state = await stateWithDrafts(transaction, actor, asked);
  const approved = [...state.fieldDrafts.keys()].filter((id) =>
    asked.columns.includes(id),
  );
  refuseRejected(approved.map((id) => state.fieldDrafts.get(id)));
  // The columns as approving leaves them live: the drafts approved, and every other column as it is
  // live, so a draft left waiting never seems to break a loop it would leave live.
  const asApproved: ColumnsState = {
    ...state,
    fieldDrafts: new Map(
      [...state.fieldDrafts].filter(([id]) => approved.includes(id)),
    ),
  };
  const dataClasses = await readDataClasses(transaction);
  const hidden = hiddenColumns(state, actor);
  const made: Change[] = [];
  const addedTo = new Set<string>();
  for (const id of approved) {
    const live = state.fields.get(id);
    const drafted = draftedField(state, id);
    // A lookup goes live linking to its Record column's table as approved, whatever its draft held.
    const field = drafted && withLookupTable(state, drafted);
    if (field === undefined) {
      refuseRemovingUsed(state, id, live?.name, { hiddenUsers: hidden });
      if (await draftsUse(transaction, { column: id }, undefined)) {
        throw new ConflictError(
          "Drafts change a column drafted to be removed; approve or discard them first",
        );
      }
      // The values deleted are as sensitive as the column, which the Approver sees, as checked above.
      made.push(
        ...(await deleteLiveField(
          transaction,
          id,
          columnChangeTier(state, [live]),
        )),
      );
      continue;
    }
    refuseSensitivePlanColumn(state, field);
    // Another editor's unpublished drafts weren't seen when this one was made, so its columns are
    // checked again as they are now.
    refuseUnusableColumns(state, field, undefined, hidden);
    refuseWorkingFromItself(asApproved, id, field);
    refuseClassGap(state, id, field, dataClasses, hidden);
    refuseUnapprovedInputs(state, field, approved);
    const after = columnRow(id, field);
    if (after.listId !== null) {
      // The list is locked, so it cannot be retired while the column comes to draw on it.
      const [list] = await transaction
        .select({ retired: lists.retired })
        .from(lists)
        .where(eq(lists.id, after.listId))
        .for("share");
      if (
        list === undefined ||
        (list.retired && live?.listId !== after.listId)
      ) {
        throw new ConflictError(
          `The list the column ${after.name} uses is no longer offered; change the column, then approve it`,
        );
      }
    }
    const before =
      live === undefined ? { ...after, required: false } : columnRow(id, live);
    await checkValuesFit(transaction, before, after, undefined);
    if (live === undefined) {
      await transaction.insert(fields).values(after);
      addedTo.add(after.tableName);
      // Only People's columns have an order kept yet.
      if (after.tableName === "people") await appendColumn(transaction, id);
      if (after.visibility !== null) {
        await recordAddedClass(
          transaction,
          actor,
          columnMoved(after.name),
          storedTier(after.visibility),
        );
      }
      made.push(
        ...fieldChanges(
          id,
          "created",
          undefined,
          after,
          columnChangeTier(state, [field]),
        ),
      );
    } else {
      const {
        name,
        listId,
        visibility,
        multiple,
        required,
        unit,
        calculation,
        linkedTable,
        lookupVia,
        lookupShows,
      } = after;
      await transaction
        .update(fields)
        .set({
          name,
          listId,
          visibility,
          multiple,
          required,
          unit,
          calculation,
          linkedTable,
          lookupVia,
          lookupShows,
        })
        .where(eq(fields.id, id));
      made.push(
        ...fieldChanges(
          id,
          "changed",
          before,
          after,
          columnChangeTier(state, [live, field]),
        ),
      );
    }
  }
  // Drafting, publishing and undo each count drafts already, so this holds the live table to the
  // cap should drafts get past them.
  for (const tableName of addedTo) {
    const refusal = addedColumnsRefusal(
      columnTableOf(tableName),
      await transaction.$count(fields, eq(fields.tableName, tableName)),
      0,
    );
    if (refusal !== undefined) throw new ConflictError(refusal);
  }
  await deleteDrafts(transaction, "field", approved);
  return made;
}

// Rejects the drafts of columns asked for, with a reason, and returns the changes to record.
export async function rejectColumnDrafts(
  transaction: Transaction,
  actor: Actor,
  asked: ColumnSelection,
  reason: string,
): Promise<Change[]> {
  const state = await stateWithDrafts(transaction, actor, asked);
  const made: Change[] = [];
  for (const id of asked.columns) {
    // Every draft asked for exists, as stateWithDrafts checks.
    const draft = state.fieldDrafts.get(id) as Draft;
    made.push(
      ...rejectionChange(
        "field",
        id,
        draft,
        reason,
        columnChangeTier(state, [
          state.fields.get(id),
          draftedField(state, id),
        ]),
      ),
    );
  }
  await rejectedIn(transaction, actor, "field", asked.columns, reason, (key) =>
    state.fields.get(key),
  );
  return made;
}
