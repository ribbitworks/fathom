// SPDX-License-Identifier: Apache-2.0

// Discarding, resubmitting, approving and rejecting drafts of the plan's records, with the drafts
// each one takes along. Part of the data access layer.

import type { Database, Transactor } from "@fathom/db";
import type { RecordRef, RecordType } from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import {
  allGeneral,
  type Change,
  recordChanges,
  type Transaction,
} from "./changes.ts";
import {
  asDraft,
  clearedRejection,
  type Draft,
  type Recorded,
  refuseRejected,
  rejectionChange,
  requireRejected,
} from "./draft-records.ts";
import { deleteDrafts, discardDrafts, reopened } from "./drafts.ts";
import { othersGivenBackIn } from "./discard-give-back.ts";
import { rejectedIn } from "./rejected-drafts.ts";
import {
  addedOnly,
  liveOnly,
  type RecordKind,
  recordExists,
  type RecordsState,
  refKey,
  shownIds,
  stateOf,
  type Touched,
  usesOf,
  versionOf,
  withVersion,
} from "./record-state.ts";
import {
  deleteValues,
  fieldOfValue,
  insertLiveValues,
  valueFieldsIn,
  type ValueRow,
  valueRows,
} from "./values.ts";
import {
  discardedWith,
  draftedRefs,
  usingRecords,
  withUsedRecords,
} from "./bound-drafts.ts";
import { refuseRecordDiscard } from "./record-discards.ts";
import { removePrivateLinksTo } from "./linked-records.ts";
import { refuseFeatureFieldChanges } from "./feature-field-editors.ts";
import {
  gone,
  idOf,
  kindOf,
  noDraft,
  noRecord,
  ownFields,
  readRecordsState,
  recordKinds,
  ruleProblem,
} from "./records.ts";
import { drafting, kindChanges } from "./record-drafting.ts";
import { usedByDrafts, usedTogether } from "./draft-use-refusals.ts";
import { publishedUnder, withSetBack } from "./discard-parts.ts";

// Discards the editor's draft of a record, so the record is as it is live, or, for one only drafted
// to be added, gone, with the drafts bound to it and the drafts of the records only drafted to be
// added that belong to any of them, whoever made them. Refused while other drafts the editor sees
// use any of them, and to an editor who may not discard the draft asked for.
export async function discardRecordDraft(
  database: Transactor,
  maker: Actor,
  type: RecordType,
  id: string,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    if (!recordExists(state, type, id)) throw new NotFoundError(noRecord);
    if (!stateOf(state, type).drafts.has(id)) throw new NotFoundError(noDraft);
    await refuseRecordDiscard(transaction, state, maker, { type, id });
    const discarded = discardedWith(state, { type, id });
    for (const ref of discarded) {
      if (ref.type !== "feature" && ref.type !== "activity") continue;
      // Discarding a change puts the live customers and feature team back, as much a change of
      // them as drafting one; discarding an addition or removal chooses neither.
      const live = stateOf(state, ref.type).live.get(ref.id);
      const drafted = versionOf(state, ref.type, ref.id);
      if (live !== undefined && drafted !== undefined) {
        refuseFeatureFieldChanges(maker, drafted, live, ref.type);
      }
    }
    const keys = new Set(discarded.map(refKey));
    const added = discarded.filter((ref) => addedOnly(state, ref.type, ref.id));
    const addedKeys = new Set(added.map(refKey));
    const usedElsewhere = draftedRefs(state).some(
      (ref) =>
        !keys.has(refKey(ref)) &&
        usesOf(kindOf(ref.type), state, ref.id).some((used) =>
          addedKeys.has(refKey(used)),
        ),
    );
    if (usedElsewhere) {
      throw new ConflictError(usedByDrafts("what this draft adds"));
    }
    // Going back to the live record must keep the rules for the drafts that rely on it, such as a
    // release on the cycles a change of pattern makes.
    let after = state;
    for (const ref of discarded) {
      after = withVersion(
        after,
        ref.type,
        ref.id,
        stateOf(state, ref.type).live.get(ref.id),
      );
    }
    const problem = ruleProblem(
      after,
      discarded
        .filter((ref) => !addedOnly(state, ref.type, ref.id))
        .map((ref) => ({
          ...ref,
          record: stateOf(state, ref.type).live.get(ref.id) as Recorded,
        })),
      maker,
    );
    if (problem !== undefined) throw new ConflictError(problem);
    // A draft others are bound to, such as a change of cycles and the releases it moves, holds
    // parts that only make sense together, so none of them goes back.
    if (discarded.length === 1) {
      await othersGivenBackIn(transaction, maker, type, [id], (recordId) =>
        stateOf(state, type).live.get(recordId),
      );
    }
    const made: Change[] = [];
    for (const ref of discarded) {
      const kind = kindOf(ref.type);
      const live = stateOf(state, ref.type).live.get(ref.id);
      const draft = stateOf(state, ref.type).drafts.get(ref.id);
      made.push(
        ...asDraft(
          withSetBack(
            (from) => kindChanges(kind, ref.id, from, live),
            versionOf(state, ref.type, ref.id),
            publishedUnder(live, draft),
          ),
        ),
        ...clearedRejection(ref.id, allGeneral, live, draft, ref.type),
      );
      await discardDrafts(transaction, maker.user.id, ref.type, [ref.id]);
    }
    return recordChanges(transaction, maker, made, "discard");
  });
}

// Sends a rejected draft of a record for approval again, unchanged.
export async function resubmitRecordDraft(
  database: Database,
  maker: Actor,
  type: RecordType,
  id: string,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    if (!recordExists(state, type, id)) throw new NotFoundError(noRecord);
    const draft = stateOf(state, type).drafts.get(id);
    if (draft === undefined) throw new NotFoundError(noDraft);
    requireRejected(draft);
    if (type === "feature" || type === "activity") {
      refuseFeatureFieldChanges(
        maker,
        stateOf(state, type).live.get(id),
        versionOf(state, type, id),
        type,
      );
    }
    await reopened(transaction, type, id);
    return recordChanges(
      transaction,
      maker,
      clearedRejection(id, allGeneral, undefined, draft, type),
      "resubmission",
    );
  });
}

function requireRecordDrafts(state: RecordsState, asked: readonly RecordRef[]) {
  if (asked.some(({ type, id }) => !stateOf(state, type).drafts.has(id))) {
    throw new NotFoundError(gone);
  }
}

// Approves the drafts of the records asked for, and those they use, applying them to the live
// records, and returns the changes made, for approvals.ts to record with the other drafts approved
// at the same time, and the values still to write: those in a column or choice only drafted to be
// added, written once it is approved with the records. The live records must still keep every rule
// once they are applied. The records as they stood come from the approval's one read of them, taken
// before it wrote any record.
export async function approveRecordDrafts(
  transaction: Transaction,
  approver: Actor,
  asked: readonly RecordRef[],
  readState: () => Promise<RecordsState>,
): Promise<{ made: Change[]; values: (readonly ValueRow[])[] }> {
  if (asked.length === 0) return { made: [], values: [] };
  const state = await readState();
  requireRecordDrafts(state, asked);
  const approved = withUsedRecords(state, asked);
  refuseRejected(
    approved.map(({ type, id }) => stateOf(state, type).drafts.get(id)),
  );
  const made: Change[] = [];
  const columnValues: ValueRow[][] = [];
  const touched: Touched[] = [];
  const removed: { kind: RecordKind; id: string }[] = [];
  for (const kind of recordKinds) {
    const live = stateOf(state, kind.type).live;
    const rows = new Map(stateOf(state, kind.type).rows);
    const table = kind.table;
    for (const id of shownIds(state, kind.type)) {
      if (!approved.some((ref) => ref.type === kind.type && ref.id === id)) {
        continue;
      }
      const before = live.get(id);
      const after = versionOf(state, kind.type, id);
      touched.push({
        type: kind.type,
        id,
        record: (after ?? before) as Recorded,
      });
      if (after === undefined) {
        removed.push({ kind, id });
        continue;
      }
      const values = ownFields(kind, after);
      if (before === undefined) {
        const row = { ...values, ...kind.added?.(rows, after) };
        await transaction.insert(table).values({ id, ...row } as never);
        rows.set(id, row);
      } else {
        await transaction
          .update(table)
          .set(values)
          .where(eq(idOf(table), id));
      }
      if (kind.addedColumns !== undefined) {
        for (const field of valueFieldsIn(before, after)) {
          // The field names an added column's value.
          /* eslint-disable security/detect-object-injection */
          const same =
            JSON.stringify(before?.[field]) === JSON.stringify(after[field]);
          /* eslint-enable security/detect-object-injection */
          if (same) {
            continue;
          }
          const fieldId = String(fieldOfValue(field));
          const { owner } = kind.addedColumns;
          await deleteValues(transaction, id, fieldId, owner);
          // The field names an added column's value.
          // eslint-disable-next-line security/detect-object-injection
          columnValues.push(valueRows(id, fieldId, after[field], owner));
        }
      }
      made.push(...kindChanges(kind, id, before, after));
    }
  }
  const drafted = await insertLiveValues(transaction, columnValues);
  // Only the kinds approved were written since the records were read, so only they are read again.
  const written = recordKinds.filter((kind) =>
    approved.some(({ type }) => type === kind.type),
  );
  const rewritten = await readRecordsState(transaction, undefined, written);
  const after = liveOnly({
    ...state,
    ...Object.fromEntries(
      written.map(({ type }) => [type, stateOf(rewritten, type)]),
    ),
  });
  // Judged before anything is deleted, so a record still linked to is refused by name rather than
  // by the database.
  const problem = ruleProblem(
    removed.reduce(
      (left, { kind, id }) => withVersion(left, kind.type, id, undefined),
      after,
    ),
    touched,
    approver,
  );
  if (problem !== undefined) throw new ConflictError(problem);
  await removePrivateLinksTo(
    transaction,
    removed.map(({ kind, id }) => ({ type: kind.type, id })),
  );
  for (const { kind, id } of removed.reverse()) {
    made.push(
      ...kindChanges(
        kind,
        id,
        stateOf(state, kind.type).live.get(id),
        undefined,
      ),
    );
    await transaction.delete(kind.table).where(eq(idOf(kind.table), id));
  }
  for (const kind of recordKinds) {
    await deleteDrafts(
      transaction,
      kind.type,
      approved.filter(({ type }) => type === kind.type).map(({ id }) => id),
    );
  }
  return { made, values: drafted };
}

// Rejects the drafts of the records asked for with a reason, refusing a draft that others use
// unless they are rejected too, and returns the changes to record.
export async function rejectRecordDrafts(
  transaction: Transaction,
  actor: Actor,
  asked: readonly RecordRef[],
  reason: string,
  readState: () => Promise<RecordsState>,
): Promise<Change[]> {
  if (asked.length === 0) return [];
  const state = await readState();
  requireRecordDrafts(state, asked);
  if (usingRecords(state, asked).length > 0) {
    throw new ConflictError(usedTogether);
  }
  const made: Change[] = [];
  for (const kind of recordKinds) {
    const ids = asked
      .filter(({ type }) => type === kind.type)
      .map(({ id }) => id);
    if (ids.length === 0) continue;
    for (const id of ids) {
      const draft = stateOf(state, kind.type).drafts.get(id) as Draft;
      made.push(...rejectionChange(kind.type, id, draft, reason, "general"));
    }
    await rejectedIn(transaction, actor, kind.type, ids, reason, (id) =>
      stateOf(state, kind.type).live.get(id),
    );
  }
  return made;
}
