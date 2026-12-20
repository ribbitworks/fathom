// SPDX-License-Identifier: Apache-2.0

// Drafting changes to lists of choices and their choices. Part of the data access layer.

import { type Database, lists, type Transactor } from "@fathom/db";
import type {
  Choice,
  ChoiceRequest,
  DraftKind,
  List,
  ListRequest,
} from "@fathom/shared";
import { draftKey, duplicateList, type Tier } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  type Actor,
  requirePermission,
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
  addDrafts,
  deleteDrafts,
  discardDrafts,
  lockDrafts,
  writeDraft,
} from "./drafts.ts";
import {
  asDraft,
  clearedRejection,
  type Draft,
  type Recorded,
} from "./draft-records.ts";
import {
  classifyDraft,
  recordMove,
  requireClassify,
  requireMove,
} from "./data-classes.ts";
import {
  listsOut,
  meaningOf,
  readMakers,
  usesFor,
  weightOf,
} from "./list-reads.ts";
import {
  choiceLabelTaken,
  choicesHaveDrafts,
  generalOnlyListIds,
  listNameTaken,
  lower,
  peoplesMeaning,
  refuseIfChosen,
  refuseIfDraftsChoose,
  refuseIfUsed,
  refuseLastKept,
  refuseMeaningMisfit,
  refusePeoplesMeaningWhileHeld,
  refuseSensitivePlanList,
  refuseWeightMisfit,
} from "./list-rules.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import { notAddedYet } from "./record-drafting.ts";
import { refuseListClass } from "./calculated-columns.ts";
import {
  addedChoices,
  choiceChanges,
  choiceExists,
  draftedChoice,
  draftedList,
  draftedOrder,
  listChanges,
  listExists,
  listOfChoice,
  listRecord,
  type ListsState,
  listTier,
  liveOrder,
  orderChanges,
  orderToHold,
  readState,
  writeOrderDraft,
} from "./list-state.ts";
import { publishedUnder, withSetBack } from "./discard-parts.ts";

export const noList = "There is no such list";
export const noChoice = "There is no such choice";
export const duplicateChoice = "This list already has a choice with that name";
export const choicesDrafted =
  "This list's choices have drafts. Approve or discard them before removing the list.";
const listToBeRemoved =
  "This list is drafted to be removed. Discard that draft to change the list.";
const choiceToBeRemoved =
  "This choice is drafted to be removed. Discard that draft to change the choice.";

// The list as the editor now sees it, with its drafts.
async function listNow(
  transaction: Transaction,
  editor: Actor,
  id: string,
): Promise<List> {
  const state = await readState(transaction, editor.user.id);
  // The list was just saved, so is there.
  return listsOut(
    state,
    await readMakers(transaction, state, editor),
    await generalOnlyListIds(transaction, editor.user.id),
    await usesFor(transaction, editor),
  ).find((other) => other.id === id) as List;
}

// Runs a change to the editor's drafts of lists, after every other change to drafts, with the lists
// as they see them.
export async function drafting<Result>(
  database: Transactor,
  editor: string,
  change: (transaction: Transaction, state: ListsState) => Promise<Result>,
): Promise<Result> {
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    return change(transaction, await readState(transaction, editor));
  });
}

// A list that exists, as its draft makes it, refusing one drafted to be removed.
function usableList(state: ListsState, id: string): Recorded {
  const list = draftedList(state, id);
  if (list === undefined) throw new ConflictError(listToBeRemoved);
  return list;
}

// A list to change, refusing one that cannot be used.
function changeableList(actor: Actor, state: ListsState, id: string): Recorded {
  if (!listExists(state, id)) throw new NotFoundError(noList);
  refuseUnseenList(actor, state, id);
  return usableList(state, id);
}

// A choice in the list as its draft makes it, refusing one that does not exist, or that it, or its
// list, is drafted to remove.
function changeableChoice(
  actor: Actor,
  state: ListsState,
  listId: string,
  id: string,
): Recorded {
  if (!listExists(state, listId)) throw new NotFoundError(noList);
  refuseUnseenList(actor, state, listId);
  usableList(state, listId);
  if (!choiceExists(state, id) || listOfChoice(state, id) !== listId) {
    throw new NotFoundError(noChoice);
  }
  const choice = draftedChoice(state, id);
  if (choice === undefined) throw new ConflictError(choiceToBeRemoved);
  return choice;
}

// Saves a list's or choice's draft as wanted and records the changes, clearing a rejection.
async function saveDraft(
  transaction: Transaction,
  maker: Actor,
  recordType: "list" | "list-item",
  id: string,
  live: Recorded | undefined,
  before: Recorded | undefined,
  after: Recorded | undefined,
  draft: Draft | undefined,
): Promise<string | null> {
  const toRecord = recordType === "list" ? listChanges : choiceChanges;
  let action: Change["action"] = "changed";
  if (before === undefined) action = "created";
  else if (after === undefined) action = "deleted";
  const made = asDraft(toRecord(id, action, before, after));
  if (made.length === 0) return null;
  await writeDraft(transaction, maker.user.id, recordType, id, live, after);
  return recordChanges(transaction, maker, [
    ...made,
    ...clearedRejection(id, allGeneral, live, draft, recordType),
  ]);
}

// A list's visibility is the tier of the columns that draw on it, so, as for a column, it can be
// given only a tier the editor sees, and only someone who sees a list's values may change it.
function refuseUnseenVisibility(actor: Actor, tier: Tier, message: string) {
  if (!seesSensitivity(actor, tier)) throw new ForbiddenError(message);
}

const unseenVisibility = "Give the list a visibility this role can see";

export const unseenDetails = (name: string) =>
  `${name} holds people's details this role can't see, so this role can't change it.`;

// Refuses a change to a list, its choices or its order to a role that can't see the list's values,
// live or as drafted.
export function refuseUnseenList(
  actor: Actor,
  state: ListsState,
  listId: string,
): void {
  const list = draftedList(state, listId) ?? state.lists.get(listId);
  refuseUnseenVisibility(
    actor,
    listTier(state, listId),
    unseenDetails(String(list?.name)),
  );
}

export async function createList(
  database: Database,
  actor: Actor,
  request: ListRequest,
): Promise<Saved<List>> {
  refuseUnseenVisibility(actor, request.visibility, unseenVisibility);
  return drafting(database, actor.user.id, async (transaction, state) => {
    if (listNameTaken(state, request.name)) {
      throw new ConflictError(duplicateList);
    }
    classifyDraft(actor, {
      live: false,
      name: request.name,
      from: "general",
      to: request.visibility,
    });
    const id = randomUUID();
    const changeSetId = await saveDraft(
      transaction,
      actor,
      "list",
      id,
      undefined,
      undefined,
      { ...request, retired: false },
      undefined,
    );
    return { result: await listNow(transaction, actor, id), changeSetId };
  });
}

type ListChange = (
  transaction: Transaction,
  state: ListsState,
  list: Recorded,
) => Promise<Recorded>;

// Drafts a change to a list's settings, or to whether it is retired.
async function changeList(
  database: Database,
  maker: Actor,
  id: string,
  change: ListChange,
): Promise<Saved<List>> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const changeSetId = await draftListChange(
      transaction,
      maker,
      state,
      id,
      change,
    );
    return { result: await listNow(transaction, maker, id), changeSetId };
  });
}

async function draftListChange(
  transaction: Transaction,
  maker: Actor,
  state: ListsState,
  id: string,
  change: ListChange,
): Promise<string | null> {
  const list = changeableList(maker, state, id);
  const after = await change(transaction, state, list);
  return saveDraft(
    transaction,
    maker,
    "list",
    id,
    state.lists.get(id),
    list,
    after,
    state.listDrafts.get(id),
  );
}

export async function updateList(
  database: Database,
  actor: Actor,
  id: string,
  request: ListRequest,
): Promise<Saved<List>> {
  return changeList(database, actor, id, listSettings(actor, id, request));
}

// The change to a list's settings a request asks for, refused where the actor can't make it.
const listSettings =
  (actor: Actor, id: string, request: ListRequest): ListChange =>
  async (transaction, state, list) => {
    const after = { ...list, ...request };
    await checkListSettings(transaction, actor, state, id, list, after);
    classifyDraft(actor, {
      live: state.lists.has(id),
      name: String(list.name),
      from: storedTier(list.visibility),
      to: request.visibility,
    });
    return after;
  };

// Refuses a list's settings as a change makes them, against the list before it: a visibility the
// actor doesn't see, or that a column drawing on it can't hold, a name another list has, or
// retiring it while a column uses it.
export async function checkListSettings(
  transaction: Transaction,
  actor: Actor,
  state: ListsState,
  id: string,
  before: Recorded | undefined,
  after: Recorded,
): Promise<void> {
  const visibility = String(after.visibility);
  await refuseSensitivePlanList(transaction, id, visibility, actor.user.id);
  refuseUnseenVisibility(actor, storedTier(visibility), unseenVisibility);
  if (listNameTaken(state, String(after.name), id)) {
    throw new ConflictError(duplicateList);
  }
  if (after.retired === true && before?.retired !== true) {
    await refuseIfUsed(transaction, id, "retired", actor.user.id);
  }
}

// Refuses removing a live list while a column uses it, or its choices have drafts.
export async function checkListRemoval(
  transaction: Transaction,
  editor: string,
  state: ListsState,
  id: string,
): Promise<void> {
  await refuseIfUsed(transaction, id, "removed", editor);
  if (choicesHaveDrafts(state, id)) throw new ConflictError(choicesDrafted);
}

// Refuses discarding a list only drafted to be added while a column uses it, or drafts choose
// its choices.
export async function checkListDiscard(
  transaction: Transaction,
  editor: string,
  state: ListsState,
  id: string,
): Promise<void> {
  await refuseIfUsed(transaction, id, "discarded", editor);
  await refuseIfDraftsChoose(transaction, editor, addedChoices(state, id));
}

export const listMoved = (name: unknown) => `the ${String(name)} list`;

// Moves a list, and so the values chosen from it, to another class: at once for an approved list,
// and in its draft for one only drafted to be added.
export async function moveListClass(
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
      .from(lists)
      .where(eq(lists.id, id))
      .for("update");
    const state = await readState(transaction, actor.user.id);
    if (row === undefined) {
      const list = changeableList(actor, state, id);
      requirePermission(actor, "configuration:edit");
      return draftListChange(
        transaction,
        actor,
        state,
        id,
        listSettings(actor, id, {
          name: String(list.name),
          description: String(list.description),
          visibility: to,
        }),
      );
    }
    changeableList(actor, state, id);
    const from = storedTier(row.visibility);
    requireMove(actor, from, to);
    if (from === to) return null;
    await refuseSensitivePlanList(transaction, id, to, actor.user.id);
    await refuseListClass(transaction, row, to, actor.user.id);
    await transaction
      .update(lists)
      .set({ visibility: to })
      .where(eq(lists.id, id));
    await recordMove(transaction, actor, listMoved(row.name), from, to);
    const before = listRecord(row);
    return recordChanges(
      transaction,
      actor,
      listChanges(id, "changed", before, { ...before, visibility: to }),
    );
  });
}

// Drafts retiring or restoring a list. A list cannot be retired while a column uses it, nor
// before it is live.
export async function setListRetired(
  database: Database,
  maker: Actor,
  id: string,
  retired: boolean,
): Promise<string | null> {
  return (
    await changeList(database, maker, id, async (transaction, state, list) => {
      if (!state.lists.has(id)) throw notAddedYet("list");
      const after = { ...list, retired };
      await checkListSettings(transaction, maker, state, id, list, after);
      return after;
    })
  ).changeSetId;
}

// The changes that discard a list's draft, and, for a list only drafted to be added, the drafts of
// its choices and their order, with each one's rejection cleared.
export function discardingList(state: ListsState, id: string): Change[] {
  const draft = state.listDrafts.get(id) as Draft;
  const live = state.lists.get(id);
  const list = draftedList(state, id);
  const action = actionTo(list, live);
  const made = [
    ...asDraft(
      withSetBack(
        (from) => listChanges(id, action, from, live),
        list,
        publishedUnder(live, draft),
      ),
    ),
    ...clearedRejection(id, allGeneral, live, draft, "list"),
  ];
  if (live !== undefined) return made;
  for (const choiceId of addedChoices(state, id)) {
    made.push(...discardingChoice(state, choiceId));
  }
  if (state.orderDrafts.has(id)) made.push(...discardingOrder(state, id));
  return made;
}

// The action that takes a record from one version to another.
function actionTo(
  before: Recorded | undefined,
  after: Recorded | undefined,
): Change["action"] {
  if (before === undefined) return "created";
  return after === undefined ? "deleted" : "changed";
}

export function discardingChoice(state: ListsState, id: string): Change[] {
  const draft = state.choiceDrafts.get(id) as Draft;
  const live = state.choices.get(id)?.record;
  const choice = draftedChoice(state, id);
  const action = actionTo(choice, live);
  return [
    ...asDraft(
      withSetBack(
        (from) => choiceChanges(id, action, from, live),
        choice,
        publishedUnder(live, draft),
      ),
    ),
    ...clearedRejection(id, allGeneral, live, draft, "list-item"),
  ];
}

export function discardingOrder(state: ListsState, listId: string): Change[] {
  const draft = state.orderDrafts.get(listId) as Draft;
  const natural = [...liveOrder(state, listId), ...addedChoices(state, listId)];
  return [
    ...asDraft(orderChanges(listId, draftedOrder(state, listId), natural)),
    ...clearedRejection(listId, allGeneral, undefined, draft, "choice-order"),
  ];
}

// Discards the editor's drafts the changes discard: each record's whose changes are recorded.
export async function removeDiscarded(
  transaction: Transaction,
  editor: string,
  made: readonly Change[],
): Promise<void> {
  const seen = new Set<string>();
  for (const { recordType, recordId } of made) {
    const key = draftKey(recordType, recordId);
    if (seen.has(key)) continue;
    seen.add(key);
    await discardDrafts(transaction, editor, recordType as DraftKind, [
      recordId,
    ]);
  }
  await removeEmptyOrders(transaction, editor);
}

// Removes drafts of lists' orders that no longer change anything, as when the choice drafted to be
// added that one placed is discarded: the published drafts, or the editor's own unpublished ones,
// leaving published ones the editor sees for publishing to remove. They hold nothing to approve, so
// nothing is recorded.
export async function removeEmptyOrders(
  transaction: Transaction,
  editor: string | undefined,
): Promise<void> {
  const state = await readState(transaction, editor);
  const empty = [...state.orderDrafts].filter(
    ([listId, draft]) =>
      (editor === undefined || draft.unpublished === true) &&
      orderToHold(state, listId, draftedOrder(state, listId)) === undefined,
  );
  const ids = empty.map(([listId]) => listId);
  if (editor === undefined)
    await deleteDrafts(transaction, "choice-order", ids);
  else await discardDrafts(transaction, editor, "choice-order", ids);
}

// Drafts deleting a list and its choices; deleting a list only drafted to be added discards its
// draft, and those of its choices. A list cannot be deleted while a column uses it, or drafted
// to be deleted while its choices or their order have drafts.
export async function deleteList(
  database: Database,
  maker: Actor,
  id: string,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const list = changeableList(maker, state, id);
    const live = state.lists.get(id);
    if (live === undefined) {
      await refuseDiscardingOthers(transaction, maker, "list", id);
      await checkListDiscard(transaction, maker.user.id, state, id);
      const made = discardingList(state, id);
      await removeDiscarded(transaction, maker.user.id, made);
      return recordChanges(transaction, maker, made, "discard");
    }
    await checkListRemoval(transaction, maker.user.id, state, id);
    return saveDraft(
      transaction,
      maker,
      "list",
      id,
      live,
      list,
      undefined,
      state.listDrafts.get(id),
    );
  });
}

// Drafts adding choices to the end of a list, in the order given, all saved together.
export async function addChoices(
  database: Database,
  maker: Actor,
  listId: string,
  requests: readonly ChoiceRequest[],
): Promise<Saved<Choice[]>> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    changeableList(maker, state, listId);
    const labels = requests.map(({ label }) => lower(label));
    if (
      new Set(labels).size !== labels.length ||
      requests.some(({ label }) => choiceLabelTaken(state, listId, label))
    ) {
      throw new ConflictError(duplicateChoice);
    }
    for (const { meaning, weight } of requests) {
      refuseMeaningMisfit(state, listId, meaning ?? null);
      refuseWeightMisfit(state, listId, weight ?? null);
    }
    const added = requests.map((request) => ({
      id: randomUUID(),
      record: {
        listId,
        label: request.label,
        description: request.description,
        retired: false,
        meaning: request.meaning ?? null,
        weight: request.weight ?? null,
      },
    }));
    await addDrafts(
      transaction,
      maker.user.id,
      "list-item",
      added.map(({ id, record }) => ({ id, fields: record })),
    );
    const changeSetId = await recordChanges(
      transaction,
      maker,
      asDraft(
        added.flatMap(({ id, record }) =>
          choiceChanges(id, "created", undefined, record),
        ),
      ),
    );
    const list = await listNow(transaction, maker, listId);
    return {
      result: added.map(
        ({ id }) => list.choices.find((choice) => choice.id === id) as Choice,
      ),
      changeSetId,
    };
  });
}

// Refuses a choice's details as a change makes them, against the choice before it: a label another
// choice in its list has, a meaning or weight that doesn't fit its list, or a meaning people's
// records act on while drafts hold the choice.
export async function checkChoiceSettings(
  transaction: Transaction,
  editor: string,
  state: ListsState,
  id: string,
  before: Recorded | undefined,
  after: Recorded,
): Promise<void> {
  const listId = String(after.listId);
  if (choiceLabelTaken(state, listId, String(after.label), id)) {
    throw new ConflictError(duplicateChoice);
  }
  refuseMeaningMisfit(state, listId, meaningOf(after));
  refuseWeightMisfit(state, listId, weightOf(after));
  if (peoplesMeaning(after.meaning) && !peoplesMeaning(before?.meaning)) {
    await refusePeoplesMeaningWhileHeld(transaction, id, after.meaning, editor);
  }
}

// Drafts a change to a choice's details, or to whether it is retired. A restored choice keeps its
// place.
async function changeChoice(
  database: Database,
  maker: Actor,
  listId: string,
  id: string,
  change: (state: ListsState, choice: Recorded) => Recorded,
): Promise<Saved<Choice>> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const choice = changeableChoice(maker, state, listId, id);
    const after = change(state, choice);
    refuseLastKept(state, listId, id, after);
    await checkChoiceSettings(
      transaction,
      maker.user.id,
      state,
      id,
      choice,
      after,
    );
    const changeSetId = await saveDraft(
      transaction,
      maker,
      "list-item",
      id,
      state.choices.get(id)?.record,
      choice,
      after,
      state.choiceDrafts.get(id),
    );
    const list = await listNow(transaction, maker, listId);
    // The choice was just saved, so is there.
    const result = list.choices.find((other) => other.id === id) as Choice;
    return { result, changeSetId };
  });
}

export async function updateChoice(
  database: Database,
  maker: Actor,
  listId: string,
  id: string,
  request: ChoiceRequest,
): Promise<Saved<Choice>> {
  return changeChoice(database, maker, listId, id, (_state, choice) => {
    const {
      meaning = meaningOf(choice),
      weight = weightOf(choice),
      ...details
    } = request;
    return { ...choice, ...details, meaning, weight };
  });
}

export async function setChoiceRetired(
  database: Database,
  maker: Actor,
  listId: string,
  id: string,
  retired: boolean,
): Promise<string | null> {
  return (
    await changeChoice(database, maker, listId, id, (state, choice) => {
      if (!state.choices.has(id)) throw notAddedYet("choice");
      return { ...choice, retired };
    })
  ).changeSetId;
}

// Drafts putting a choice just after another in its list, or at the top, as a new order of the
// list's choices.
export async function moveChoice(
  database: Database,
  maker: Actor,
  listId: string,
  id: string,
  after: string | null,
): Promise<string | null> {
  if (after === id) {
    throw new BadRequestError("A choice cannot follow itself");
  }
  return drafting(database, maker.user.id, async (transaction, state) => {
    changeableChoice(maker, state, listId, id);
    const before = draftedOrder(state, listId);
    const others = before.filter((other) => other !== id);
    const at = after === null ? 0 : others.indexOf(after) + 1;
    if (after !== null && at === 0) {
      throw new BadRequestError(
        "Choices can only follow choices in the same list.",
      );
    }
    const wanted = [...others.slice(0, at), id, ...others.slice(at)];
    const made = asDraft(orderChanges(listId, before, wanted));
    if (made.length === 0) return null;
    await writeOrderDraft(transaction, maker.user.id, state, listId, wanted);
    const draft = state.orderDrafts.get(listId);
    return recordChanges(transaction, maker, [
      ...made,
      ...clearedRejection(listId, allGeneral, undefined, draft, "choice-order"),
    ]);
  });
}

// Drafts removing a choice; removing one only drafted to be added discards its draft. A choice
// cannot be removed while people have it, live or in a draft.
export async function deleteChoice(
  database: Database,
  maker: Actor,
  listId: string,
  id: string,
): Promise<string | null> {
  return drafting(database, maker.user.id, async (transaction, state) => {
    const choice = changeableChoice(maker, state, listId, id);
    const live = state.choices.get(id)?.record;
    refuseLastKept(state, listId, id, undefined);
    if (live === undefined) {
      await refuseDiscardingOthers(transaction, maker, "list-item", id);
      await refuseIfDraftsChoose(transaction, maker.user.id, [id]);
      const made = discardingChoice(state, id);
      await removeDiscarded(transaction, maker.user.id, made);
      return recordChanges(transaction, maker, made, "discard");
    }
    await refuseIfChosen(transaction, id, maker.user.id);
    return saveDraft(
      transaction,
      maker,
      "list-item",
      id,
      live,
      choice,
      undefined,
      state.choiceDrafts.get(id),
    );
  });
}
