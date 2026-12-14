// SPDX-License-Identifier: Apache-2.0

// Drafting columns added to tables: adding, changing, moving to another class and removing them,
// and discarding or resubmitting their drafts. The caller checks the actor may set up the column's
// table.

import { type Database, fields, type Transactor } from "@fathom/db";
import {
  canChangeOverTimeOn,
  columnNameField,
  type ColumnTable,
  columnTableOf,
  type Field,
  type FieldRequest,
  fieldTypeSchema,
  linkedTableSchema,
  type Tier,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  type Actor,
  mostSensitive,
  seesSensitivity,
  storedTier,
} from "../access.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../errors.ts";
import {
  allGeneral,
  type Change,
  recordChanges,
  type Saved,
  type Transaction,
} from "./changes.ts";
import {
  classifyDraft,
  readDataClasses,
  recordMove,
  requireClassify,
  requireMove,
} from "./data-classes.ts";
import {
  actionTo,
  asDraft,
  clearedRejection,
  type Draft,
  type Recorded,
  requireRejected,
} from "./draft-records.ts";
import {
  discardDrafts,
  draftingWith,
  lockDrafts,
  reopened,
  writeDraft,
} from "./drafts.ts";
import { draftsUse } from "./drafted-values.ts";
import { typeOf } from "./column-types.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import {
  refuseBringingBackLoop,
  refuseClassGap,
  refuseRemovingUsed,
  refuseUnusableColumns,
  refuseWorkingFromItself,
} from "./calculated-columns.ts";
import { withLookupTable } from "./lookup-columns.ts";
import { checkValuesFit, fieldChanges } from "./fields.ts";
import { unseenDetails } from "./lists.ts";
import { discardingNewList, draftNewList } from "./new-lists.ts";
import { readKeyNumber } from "./record-keys.ts";
import {
  refuseAddedColumnsPast,
  badRequest,
  checkList,
  columnRow,
  type ColumnsState,
  columnTier,
  draftedField,
  duplicateField,
  fieldExists,
  fieldRecord,
  hiddenColumns,
  isOnTable,
  mayRemoveValuesOf,
  nameTaken,
  noField,
  columnEditor,
  policyOf,
  readColumnsState,
  refuseRequiredNote,
  refuseSensitivePlanColumn,
  refuseUnseenLinkedTable,
  seenByAll,
  seesSubmittedDraftOf,
  seesLinksOf,
  table,
  toBeRemoved,
  toFieldOut,
} from "./column-state.ts";
import { seesLinksTo } from "./column-types.ts";

const drafting = <Result>(
  database: Transactor,
  editor: string,
  change: (transaction: Transaction, state: ColumnsState) => Promise<Result>,
) => draftingWith(database, editor, readColumnsState, change);

// A column's settings as a request asks for them, as recorded.
const requested = (request: FieldRequest, tableName: unknown): Recorded => ({
  tableName,
  name: request.name,
  type: request.type,
  listId: request.listId ?? null,
  visibility: request.visibility ?? null,
  linkedTable: request.linkedTable ?? null,
  multiple: request.multiple,
  required: request.required,
  unit: request.unit ?? null,
  calculation: request.calculation ?? null,
  lookupVia: request.lookupVia ?? null,
  lookupShows: request.lookupShows ?? null,
  // Set when the column is added; a change that names none keeps it.
  ...(request.dated === undefined ? {} : { dated: request.dated }),
});

const sameType = "A column's type cannot change";

const sameTable = "A Record column's table cannot change";

const sameDating = "A column cannot start or stop changing over time";

const datedOnPeople = "Only a People column changes over time";

const listsOnLists = "A list for this table's columns is made on Lists";

// Saves a column's draft as wanted and records the changes, clearing a rejection.
async function saveFieldDraft(
  transaction: Transaction,
  maker: Actor,
  state: ColumnsState,
  id: string,
  before: Recorded | undefined,
  after: Recorded | undefined,
  // Changes drafted with the column, such as a new list it draws on, recorded with its own.
  drawnOn: readonly Change[] = [],
): Promise<string | null> {
  const action = actionTo(before, after);
  const live = state.fields.get(id);
  const made = asDraft(
    fieldChanges(
      id,
      action,
      before && columnRow(id, before),
      after && columnRow(id, after),
    ),
  );
  if (made.length === 0) return null;
  await writeDraft(transaction, maker.user.id, "field", id, live, after);
  return recordChanges(transaction, maker, [
    ...drawnOn,
    ...made,
    ...clearedRejection(
      id,
      allGeneral,
      live,
      state.fieldDrafts.get(id),
      "field",
    ),
  ]);
}

const unseenTier =
  "Choose a list, or a visibility, whose details this role can see";

// Refuses a column whose tier the actor cannot see: a column may be given only a tier its creator
// can see, and, as with removing one, only someone who sees a column's details may change it.
function refuseUnseenTier(
  actor: Actor,
  state: ColumnsState,
  field: Recorded,
  message = unseenTier,
) {
  // Columns on the plan's tables are General, which refuseSensitivePlanColumn holds them
  // to.
  if (policyOf(field.tableName).generalOnly) return;
  if (!seesSensitivity(actor, columnTier(state, field))) {
    throw new ForbiddenError(message);
  }
}

// Discards a column's draft, and a list made with a column that the draft drew on and no column
// draws on any longer, recorded as one discard.
async function discardColumn(
  transaction: Transaction,
  maker: Actor,
  state: ColumnsState,
  id: string,
  drafted: Recorded,
): Promise<string | null> {
  const made = discardingField(state, id);
  await discardDrafts(transaction, maker.user.id, "field", [id]);
  // Only a table whose columns make lists takes one along, so a People column, which may draw on a
  // list made with a column on a table of the plan, never discards it without Edit Configuration.
  const listMade =
    policyOf(drafted.tableName).newLists &&
    typeof drafted.listId === "string" &&
    drafted.listId !== state.fields.get(id)?.listId
      ? await discardingNewList(transaction, maker, state.lists, drafted.listId)
      : [];
  return recordChanges(transaction, maker, [...made, ...listMade], "discard");
}

// Drafts adding a column at the end of a table. It can be required only while the table has no
// records yet.
export async function createField(
  database: Database,
  actor: Actor,
  request: FieldRequest,
  tableName: ColumnTable = table,
): Promise<Saved<Field>> {
  return drafting(database, actor.user.id, async (transaction, state) => {
    if (nameTaken(state, request.name, undefined, tableName)) {
      throw new ConflictError(duplicateField, columnNameField);
    }
    refuseAddedColumnsPast(state, tableName, 1);
    if (
      request.dated === true &&
      !canChangeOverTimeOn(tableName, request.type)
    ) {
      throw new BadRequestError(datedOnPeople);
    }
    if (request.listId !== undefined) {
      await checkList(transaction, state, request.listId, badRequest);
    }
    if (request.newList !== undefined && !policyOf(tableName).newLists) {
      throw new BadRequestError(listsOnLists);
    }
    const newList =
      request.newList === undefined
        ? undefined
        : await draftNewList(
            transaction,
            actor,
            state.lists,
            request.newList,
            tableName,
          );
    const id = randomUUID();
    const field = withLookupTable(
      state,
      requested(
        newList === undefined ? request : { ...request, listId: newList.id },
        tableName,
      ),
    );
    refuseUnseenTier(actor, state, field);
    // A new list is General, as drafted above, and isn't in the state read before it.
    if (newList === undefined) refuseSensitivePlanColumn(state, field);
    refuseUnseenLinkedTable(actor, field);
    refuseRequiredNote(field);
    refuseUnusableColumns(state, field);
    refuseClassGap(
      state,
      id,
      field,
      await readDataClasses(transaction),
      hiddenColumns(state, actor),
    );
    classifyDraft(actor, {
      live: false,
      name: request.name,
      from: "general",
      to: ownClass(id, field),
    });
    // A new column has no values, so it can be required only while there is no one yet.
    await checkValuesFit(
      transaction,
      { ...columnRow(id, field), required: false },
      request,
      actor.user.id,
    );
    const changeSetId = await saveFieldDraft(
      transaction,
      actor,
      state,
      id,
      undefined,
      field,
      newList?.changes,
    );
    return {
      result: toFieldOut(
        id,
        await readKeyNumber(transaction, "column", id),
        field,
      ),
      changeSetId,
    };
  });
}

// A column as its draft makes it, refusing one that does not exist or is drafted to be removed.
function changeableField(
  actor: Actor,
  state: ColumnsState,
  id: string,
  tableName: ColumnTable,
): Recorded {
  if (
    !fieldExists(state, id) ||
    !isOnTable(state, id, tableName) ||
    !seesLinksOf(state, actor, id) ||
    !seesSubmittedDraftOf(state, actor, id)
  ) {
    throw new NotFoundError(noField);
  }
  const field = draftedField(state, id);
  if (field === undefined) throw new ConflictError(toBeRemoved);
  return field;
}

// Drafts a change to a column's settings, which must fit the records' values, live and in drafts.
export async function updateField(
  database: Database,
  actor: Actor,
  id: string,
  request: FieldRequest,
  tableName: ColumnTable = table,
): Promise<Saved<Field>> {
  return drafting(database, actor.user.id, (transaction, state) =>
    changeField(transaction, actor, state, id, request, tableName),
  );
}

// Refuses changing a column, as it was before and as it is live, whose details the actor doesn't
// see.
export function refuseUnseenColumn(
  actor: Actor,
  state: ColumnsState,
  id: string,
  before: Recorded,
): void {
  const unseen = unseenDetails(String(before.name));
  for (const seen of new Set([before, state.fields.get(id)])) {
    if (seen !== undefined) refuseUnseenTier(actor, state, seen, unseen);
  }
}

// Refuses a column's settings as a change makes them, from the column before it, if it was there:
// a name another column on its table has, values in drafts its settings no longer fit, a list it
// newly draws on that can't be drawn on, a class the actor doesn't see, or that the plan's tables
// can't hold, or a calculation it can't make.
export async function checkColumnSettings(
  transaction: Transaction,
  actor: Actor,
  state: ColumnsState,
  id: string,
  before: Recorded | undefined,
  after: Recorded,
  refusal: (message: string) => Error,
): Promise<void> {
  const previous = state.fields.get(id) ?? before;
  const listBefore =
    previous === undefined ? null : columnRow(id, previous).listId;
  if (nameTaken(state, String(after.name), id, after.tableName)) {
    throw new ConflictError(duplicateField, columnNameField);
  }
  refuseRequiredNote(after);
  refuseUnseenLinkedTable(actor, after);
  const wanted = columnRow(id, after);
  // The live values are checked against the live column, so a change already drafted is checked
  // again here.
  const live = state.fields.get(id);
  const current = columnRow(id, live ?? { ...after, required: false });
  await checkValuesFit(transaction, current, wanted, actor.user.id);
  if (wanted.listId !== null && wanted.listId !== listBefore) {
    await checkList(transaction, state, wanted.listId, refusal);
  }
  refuseUnseenTier(actor, state, after);
  refuseSensitivePlanColumn(state, after);
  refuseUnusableColumns(state, after);
  refuseWorkingFromItself(state, id, after);
  refuseClassGap(
    state,
    id,
    after,
    await readDataClasses(transaction),
    hiddenColumns(state, actor),
  );
}

async function changeField(
  transaction: Transaction,
  actor: Actor,
  state: ColumnsState,
  id: string,
  request: FieldRequest,
  tableName: ColumnTable,
): Promise<Saved<Field>> {
  const field = changeableField(actor, state, id, tableName);
  const live = state.fields.get(id);
  refuseUnseenColumn(actor, state, id, field);
  const kept = columnRow(id, field);
  if (kept.type !== request.type) {
    throw new BadRequestError(sameType);
  }
  if (request.dated !== undefined && request.dated !== kept.dated) {
    throw new BadRequestError(sameDating);
  }
  const after = withLookupTable(state, {
    ...field,
    ...requested(request, field.tableName),
  });
  if (kept.type === "record" && kept.linkedTable !== after.linkedTable) {
    throw new BadRequestError(sameTable);
  }
  await checkColumnSettings(
    transaction,
    actor,
    state,
    id,
    field,
    after,
    badRequest,
  );
  classifyDraft(actor, {
    live: live !== undefined,
    name: String(field.name),
    from: ownClass(id, field),
    to: ownClass(id, after),
  });
  const changeSetId = await saveFieldDraft(
    transaction,
    actor,
    state,
    id,
    field,
    after,
  );
  return {
    result: toFieldOut(
      id,
      await readKeyNumber(transaction, "column", id),
      after,
    ),
    changeSetId,
  };
}

export const columnMoved = (name: unknown) => `the ${String(name)} column`;

// The class a column holds of its own, General for one that takes its list's.
const ownClass = (id: string, field: Recorded): Tier =>
  storedTier(columnRow(id, field).visibility ?? "general");

const takesListsClass =
  "This column takes its list's class, so change the list's class instead";

// Gives a column only drafted to be added another class in its draft, as its own dialog does.
async function classifyAddedField(
  transaction: Transaction,
  actor: Actor,
  state: ColumnsState,
  id: string,
  to: Tier,
): Promise<string | null> {
  // A column that isn't live is only ever a draft adding it.
  const field = draftedField(state, id);
  if (
    field === undefined ||
    !seesLinksOf(state, actor, id) ||
    !seesSubmittedDraftOf(state, actor, id)
  ) {
    throw new NotFoundError(noField);
  }
  columnEditor(actor, columnTableOf(field.tableName));
  const row = columnRow(id, field);
  if (row.visibility === null) throw new BadRequestError(takesListsClass);
  const { unit, calculation, lookupVia, lookupShows } =
    typeOf(field).settings(field);
  const { changeSetId } = await changeField(
    transaction,
    actor,
    state,
    id,
    {
      name: row.name,
      type: fieldTypeSchema.parse(row.type),
      visibility: to,
      ...(row.linkedTable === null
        ? {}
        : { linkedTable: linkedTableSchema.parse(row.linkedTable) }),
      multiple: row.multiple,
      required: row.required,
      ...(unit === null ? {} : { unit }),
      ...(calculation === null ? {} : { calculation }),
      ...(lookupVia === null ? {} : { lookupVia }),
      ...(lookupShows === null ? {} : { lookupShows }),
    },
    columnTableOf(row.tableName),
  );
  return changeSetId;
}

// Moves a column with a class of its own, rather than its list's, to another class: at once for an
// approved column, and in its draft for one only drafted to be added.
export async function moveColumnClass(
  database: Database,
  actor: Actor,
  id: string,
  to: Tier,
): Promise<string | null> {
  requireClassify(actor);
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const [row] = await transaction
      .select()
      .from(fields)
      .where(eq(fields.id, id))
      .for("update");
    // A private page's column is its maker's alone, so for everyone else it is not there, as a
    // column linking to a table the actor doesn't see isn't.
    if (
      row !== undefined &&
      (row.pageId !== null || !seesLinksTo(actor, row.linkedTable))
    ) {
      throw new NotFoundError(noField);
    }
    const state = await readColumnsState(transaction, actor.user.id);
    if (row === undefined) {
      return classifyAddedField(transaction, actor, state, id, to);
    }
    if (draftedField(state, id) === undefined) {
      throw new ConflictError(toBeRemoved);
    }
    if (row.visibility === null) {
      throw new BadRequestError(takesListsClass);
    }
    const from = storedTier(row.visibility);
    requireMove(actor, from, to);
    if (from === to) return null;
    if (policyOf(row.tableName).generalOnly) {
      throw new ConflictError(
        `${seenByAll(row.tableName)}, so they stay General`,
      );
    }
    refuseClassGap(
      state,
      id,
      { ...fieldRecord(row), visibility: to },
      await readDataClasses(transaction),
      hiddenColumns(state, actor),
    );
    await transaction
      .update(fields)
      .set({ visibility: to })
      .where(eq(fields.id, id));
    await recordMove(transaction, actor, columnMoved(row.name), from, to);
    const before = fieldRecord(row);
    return recordChanges(
      transaction,
      actor,
      fieldChanges(
        id,
        "changed",
        columnRow(id, before),
        columnRow(id, { ...before, visibility: to }),
      ),
    );
  });
}

// The changes that discard a column's draft.
// Called only for a column that has a draft.
function discardingField(state: ColumnsState, id: string): Change[] {
  const draft = state.fieldDrafts.get(id) as Draft;
  const live = state.fields.get(id);
  const field = draftedField(state, id);
  const action = actionTo(field, live);
  return [
    ...asDraft(
      fieldChanges(
        id,
        action,
        field && columnRow(id, field),
        live && columnRow(id, live),
      ),
    ),
    ...clearedRejection(id, allGeneral, live, draft, "field"),
  ];
}

// Refuses discarding a column drafted to be added while people's drafts, as the editor sees them,
// give anyone a value in it.
export async function refuseIfDraftsFill(
  transaction: Transaction,
  editor: string,
  id: string,
  field: Recorded,
): Promise<void> {
  if (await draftsUse(transaction, { column: id }, editor)) {
    throw new ConflictError(
      `The ${String(field.name)} column can't be discarded while other drafts depend on it. Discard those drafts, or change them so they no longer use it, then try again.`,
    );
  }
}

// Refuses removing a live column, as the actor's drafts make it and as it is live, while drafts, as
// they see them, change its values, or where the actor may not remove its values.
export async function checkColumnRemoval(
  transaction: Transaction,
  actor: Actor,
  state: ColumnsState,
  id: string,
  field: Recorded,
  live: Recorded,
): Promise<void> {
  if (await draftsUse(transaction, { column: id }, actor.user.id)) {
    throw new ConflictError(
      `Drafts change ${String(field.name)}; approve or discard them before deleting the column`,
    );
  }
  const tier = mostSensitive([
    columnTier(state, field),
    columnTier(state, live),
  ]);
  if (!mayRemoveValuesOf(actor, field, tier)) {
    throw new ForbiddenError(unseenDetails(String(field.name)));
  }
}

// Drafts removing a column and its values; removing a column only drafted to be added discards its
// draft. On People the actor must also see the class of the column's values, and no draft of a
// person may change them.
export async function deleteField(
  database: Database,
  actor: Actor,
  id: string,
  tableName: ColumnTable = table,
): Promise<string | null> {
  return drafting(database, actor.user.id, async (transaction, state) => {
    const field = changeableField(actor, state, id, tableName);
    refuseRemovingUsed(state, id, field.name, {
      hiddenUsers: hiddenColumns(state, actor),
    });
    const live = state.fields.get(id);
    if (live === undefined) {
      await refuseDiscardingOthers(transaction, actor, "field", id);
      await refuseIfDraftsFill(transaction, actor.user.id, id, field);
      return discardColumn(transaction, actor, state, id, field);
    }
    await checkColumnRemoval(transaction, actor, state, id, field, live);
    return saveFieldDraft(transaction, actor, state, id, field, undefined);
  });
}

// Which draft of an added column, by its identifier and table, which is People unless given.
export interface ColumnDraftTarget {
  id: string;
  table?: ColumnTable;
}

function draftOf(
  actor: Actor,
  state: ColumnsState,
  target: ColumnDraftTarget,
): Draft {
  if (
    !isOnTable(state, target.id, target.table ?? table) ||
    !seesLinksOf(state, actor, target.id) ||
    !seesSubmittedDraftOf(state, actor, target.id)
  ) {
    throw new NotFoundError("There is no such draft");
  }
  const draft = state.fieldDrafts.get(target.id);
  if (draft === undefined) throw new NotFoundError("There is no such draft");
  return draft;
}

// Discards a draft of a column.
export async function discardColumnDraft(
  database: Transactor,
  maker: Actor,
  target: ColumnDraftTarget,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const { id } = target;
    const draft = draftOf(maker, state, target);
    await refuseDiscardingOthers(transaction, maker, "field", id);
    const live = state.fields.get(id);
    // A column not live is only drafted to be added, so its draft holds all its settings.
    if (live === undefined) {
      refuseRemovingUsed(state, id, draft.fields.name, {
        hiddenUsers: hiddenColumns(state, maker),
      });
      await refuseIfDraftsFill(transaction, maker.user.id, id, draft.fields);
    } else {
      // The live column comes back, which other columns' drafts may now follow.
      refuseBringingBackLoop(
        state,
        id,
        live,
        "discard",
        hiddenColumns(state, maker),
      );
    }
    return discardColumn(transaction, maker, state, id, draft.fields);
  });
}

// Refuses sending a column's draft again to a role that couldn't make it now: a removal needs
// what removing its values needs, and any other change sight of the column's values, live and
// drafted, as drafting them does.
function refuseResubmitting(actor: Actor, state: ColumnsState, id: string) {
  const live = state.fields.get(id);
  const field = draftedField(state, id);
  if (field === undefined) {
    // A removal, whose draft only ever removes a live column.
    const removed = live as Recorded;
    if (!mayRemoveValuesOf(actor, removed, columnTier(state, removed))) {
      throw new ForbiddenError(unseenDetails(String(removed.name)));
    }
    return;
  }
  for (const version of [live, field].filter((one) => one !== undefined)) {
    refuseUnseenTier(actor, state, version, unseenDetails(String(field.name)));
  }
}

// Sends a rejected draft of a column for approval again, unchanged.
export async function resubmitColumnDraft(
  database: Database,
  maker: Actor,
  target: ColumnDraftTarget,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const { id } = target;
    const draft = draftOf(maker, state, target);
    requireRejected(draft);
    refuseResubmitting(maker, state, id);
    await reopened(transaction, "field", id);
    return recordChanges(
      transaction,
      maker,
      clearedRejection(id, allGeneral, undefined, draft, "field"),
      "resubmission",
    );
  });
}
