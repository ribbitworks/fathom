// SPDX-License-Identifier: Apache-2.0

// The rules a change to a column goes through, checked again on publishing a private change of it,
// against the data as it is now. Part of the data access layer.

import { columnTableOf } from "@fathom/shared";
import { refuseBringingBackLoop } from "./calculated-columns.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import { type Transaction } from "./changes.ts";
import { type Actor } from "../access.ts";
import {
  checkColumnRemoval,
  checkColumnSettings,
  refuseIfDraftsFill,
} from "./column-drafts.ts";
import {
  type ColumnsState,
  draftedField,
  hiddenColumns,
  noField,
  readColumnsState,
  refuseAddedColumnsPast,
  seesColumnIn,
} from "./column-state.ts";
import { type Recorded, wantsNoDraft } from "./draft-records.ts";

const conflict = (message: string) => new ConflictError(message);

// A column as the user's draft makes it, its removal or its taking back, with the columns as the
// user's drafts make them and as everyone else has them, checked as the actor.
export async function checkColumnDraft(
  transaction: Transaction,
  actor: Actor,
  mine: ColumnsState,
  theirs: ColumnsState,
  id: string,
  row: { action: string; fields: Recorded },
): Promise<void> {
  const live = theirs.fields.get(id);
  if (wantsNoDraft(row)) {
    const added = draftedField(theirs, id);
    if (live === undefined && added !== undefined) {
      await refuseIfDraftsFill(transaction, actor.user.id, id, added);
    }
    // Taking back a draft of a live column puts its live settings back, which a draft published
    // meanwhile may follow.
    if (live !== undefined) {
      refuseBringingBackLoop(
        mine,
        id,
        live,
        "discard",
        hiddenColumns(mine, actor),
      );
    }
    return;
  }
  // A column since removed, or moved past the actor's class, is not there for them, as when
  // drafting.
  if (!seesColumnIn(mine, actor, id)) throw new NotFoundError(noField);
  const after = draftedField(mine, id);
  // A removal is of a live column, which a column seen without a draft adding it is.
  if (after === undefined) {
    await checkColumnRemoval(transaction, actor, mine, id, live as Recorded);
    return;
  }
  // Where someone else's published draft removes the column, a change kept over it changes it live.
  const before = draftedField(theirs, id) ?? live;
  await checkColumnSettings(
    transaction,
    actor,
    mine,
    id,
    before,
    after,
    conflict,
  );
}

// Refuses discarding a user's private changes of columns where one's settings, as the discard leaves
// them, would follow another column's draft round to itself; checked once the discard is made, so
// every change it takes back is taken back.
export async function refuseLoopsBroughtBack(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  const state = await readColumnsState(transaction, actor.user.id);
  const hidden = hiddenColumns(state, actor);
  for (const id of ids) {
    const settings = draftedField(state, id);
    if (settings !== undefined) {
      refuseBringingBackLoop(state, id, settings, "discard", hidden);
    }
  }
}

// Refuses a publish once the drafts it published leave a table it adds columns to past the cap.
// Counted after they are in, so several added at once, and any taken back, count as they end up,
// with drafts others published first.
export async function refuseColumnsPastCap(
  transaction: Transaction,
  rows: readonly { recordType: string; action: string; fields: Recorded }[],
): Promise<void> {
  const tables = new Set(
    rows
      .filter(
        ({ recordType, action }) =>
          recordType === "field" && action === "created",
      )
      .map(({ fields }) => columnTableOf(fields.tableName)),
  );
  if (tables.size === 0) return;
  const published = await readColumnsState(transaction);
  for (const table of tables) refuseAddedColumnsPast(published, table, 0);
}
