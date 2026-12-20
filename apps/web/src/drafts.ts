// SPDX-License-Identifier: Apache-2.0

// Drafts chosen to approve or reject, by kind: sending a decision to the server, the other drafts
// one takes along, and how the drafts are named.

import {
  type ColumnTable,
  type Decided,
  type DecidedKind,
  decidedKindOf,
  type DraftState,
  draftsWhere,
  type FeatureTeam,
  type Field,
  type List,
  type Person,
  type RecordRef,
  savedSchema,
  sameOrder,
} from "@fathom/shared";
import { sendJsonFor } from "./api.ts";
import { decidedName, type DraftLike } from "./draft-marks.ts";
import { plannedHireName } from "./people-rows.ts";
import {
  type RecordNode,
  recordKey,
  recordNames,
  recordsJoined,
  recordsWithout,
  rejectedRecords,
  usedRecords,
  usingRecords,
} from "./record-drafts.ts";

// Drafts chosen to approve or reject, by kind: an order is named by its list.
export interface DraftSelection {
  people: string[];
  plannedHires: string[];
  featureTeams: string[];
  lists: string[];
  choices: string[];
  orders: string[];
  columns: string[];
  // The plan's records, such as schedules, by kind.
  records: RecordRef[];
}

export const noDrafts = (): DraftSelection => ({
  people: [],
  plannedHires: [],
  featureTeams: [],
  lists: [],
  choices: [],
  orders: [],
  columns: [],
  records: [],
});

export const draftTotal = (selection: DraftSelection) =>
  selection.people.length +
  selection.plannedHires.length +
  selection.featureTeams.length +
  selection.lists.length +
  selection.choices.length +
  selection.orders.length +
  selection.columns.length +
  selection.records.length;

// The lists and columns that say who decides a draft of a column, or of a list or choice made with
// one, by the column's table.
export interface DecidedBy {
  lists: readonly List[];
  fields: readonly Field[];
}

// The drafts chosen that a user who decides drafts of these kinds may not decide.
export function beyondRole(
  selection: DraftSelection,
  approves: readonly DecidedKind[],
  { lists, fields }: DecidedBy,
): DraftSelection {
  const allows = (decided: Decided) =>
    approves.includes(decidedKindOf(decided));
  const listTables = new Map(lists.map((list) => [list.id, list.draft]));
  const choiceTables = new Map(
    choicesOf(lists).map(({ choice }) => [choice.id, choice.draft]),
  );
  const refused = (
    kind: "list" | "list-item",
    ids: readonly string[],
    tableOf: (id: string) => ColumnTable | undefined,
  ) => ids.filter((id) => !allows({ kind, table: tableOf(id) }));
  return {
    ...draftsWhere(selection, (kind) => !allows({ kind })),
    // A column the page doesn't hold is left to an approver who sees its table.
    columns: selection.columns.filter((id) => {
      const field = fields.find((one) => one.id === id);
      return (
        field === undefined || !allows({ kind: "field", table: field.table })
      );
    }),
    lists: refused(
      "list",
      selection.lists,
      (id) => listTables.get(id)?.madeWith,
    ),
    choices: refused(
      "list-item",
      selection.choices,
      (id) => choiceTables.get(id)?.madeWith,
    ),
  };
}

// Whether a user who decides drafts of these kinds may approve or reject every draft chosen.
export const mayDecide = (
  approves: readonly DecidedKind[],
  selection: DraftSelection,
  decidedBy: DecidedBy,
): boolean => draftTotal(beyondRole(selection, approves, decidedBy)) === 0;

// Approves the drafts chosen, and those they use, all together, and gives the change set that
// applied them.
export async function approveDrafts(
  selection: DraftSelection,
): Promise<string | null> {
  return (
    await sendJsonFor("POST", "/api/drafts/approval", selection, savedSchema)
  ).changeSetId;
}

// Rejects the drafts chosen, with a reason, and gives the change set that recorded it, or null when
// every one was already rejected for that reason.
export async function rejectDrafts(
  selection: DraftSelection,
  reason: string,
): Promise<string | null> {
  return (
    await sendJsonFor(
      "POST",
      "/api/drafts/rejection",
      { ...selection, reason },
      savedSchema,
    )
  ).changeSetId;
}

export const choicesOf = (lists: readonly List[]) =>
  lists.flatMap((list) => list.choices.map((choice) => ({ list, choice })));

// The choices only drafted to be added that a list's draft of its order uses, as the server says.
function placedByOrder(list: List): string[] {
  return list.orderDraft?.uses ?? [];
}

// The People table's columns and its people, and the plan's records, where the selection may hold
// them.
export interface Columns {
  fields: readonly Field[];
  people?: readonly Person[] | undefined;
  records?: readonly RecordNode[] | undefined;
  featureTeams?: readonly FeatureTeam[] | undefined;
}

// Whether a column is only drafted to be added, so holds nothing live, even one worked out from live
// columns, such as a lookup.
export const addedByDraft = (field: Pick<Field, "draft"> | undefined) =>
  field?.draft?.action === "created";

const addedField = (fields: readonly Field[], id: string) =>
  addedByDraft(fields.find((field) => field.id === id));

// A list only drafted to be added.
const addedList = (lists: readonly List[], id: string) =>
  lists.find((list) => list.id === id)?.draft?.action === "created";

// A draft of a record that holds values in added columns: a person's, or a feature's.
interface ValueHolder {
  values?: Readonly<Record<string, readonly string[]>> | undefined;
  draft?:
    | { changed: readonly string[]; unpublished?: boolean | undefined }
    | undefined;
}

// The columns, and choices, only drafted to be added that a person's or feature's draft gives it.
function usedByHolder(
  holder: ValueHolder,
  lists: readonly List[],
  fields: readonly Field[],
): { columns: string[]; choices: string[] } {
  const added = new Set(
    choicesOf(lists)
      .filter(({ choice }) => choice.draft?.action === "created")
      .map(({ choice }) => choice.id),
  );
  // Any column a draft gives a value, of choices, a link, a note or a number, is among what it changes.
  const changed = holder.draft?.changed ?? [];
  const values = Object.entries(holder.values ?? {}).filter(([id]) =>
    changed.includes(id),
  );
  return {
    columns: changed.filter((id) => addedField(fields, id)),
    choices: values.flatMap(([, chosen]) =>
      chosen.filter((id) => added.has(id)),
    ),
  };
}

// The other drafts approving the selection approves too: the columns and choices only drafted to be
// added that people and features are given, the choices an order places that are only drafted to be
// added, the lists only drafted to be added that any of those choices are added to or columns draw
// on, and the plan's records the records chosen use.
export function usedDrafts(
  selection: DraftSelection,
  lists: readonly List[],
  columns?: Columns,
): DraftSelection {
  const fields = columns?.fields ?? [];
  const nodes = columns?.records ?? [];
  const records = usedRecords(selection.records, nodes);
  const approved = new Set([...selection.records, ...records].map(recordKey));
  const choices = new Set<string>();
  const fieldIds = new Set<string>();
  for (const holder of [
    ...(columns?.people ?? []).filter(({ id }) =>
      selection.people.includes(id),
    ),
    ...nodes.filter(({ ref }) => approved.has(recordKey(ref))),
  ]) {
    const used = usedByHolder(holder, lists, fields);
    for (const id of used.columns) fieldIds.add(id);
    for (const id of used.choices) choices.add(id);
  }
  for (const listId of selection.orders) {
    const list = lists.find(({ id }) => id === listId);
    for (const id of list === undefined ? [] : placedByOrder(list)) {
      choices.add(id);
    }
  }
  const listIds = new Set<string>();
  for (const { list, choice } of choicesOf(lists)) {
    if (
      (selection.choices.includes(choice.id) || choices.has(choice.id)) &&
      choice.draft?.action === "created" &&
      addedList(lists, list.id)
    ) {
      listIds.add(list.id);
    }
  }
  for (const { id, listId } of fields) {
    if (
      (selection.columns.includes(id) || fieldIds.has(id)) &&
      listId !== null &&
      addedList(lists, listId)
    ) {
      listIds.add(listId);
    }
  }
  return {
    ...noDrafts(),
    lists: [...listIds].filter((id) => !selection.lists.includes(id)),
    choices: [...choices].filter((id) => !selection.choices.includes(id)),
    columns: [...fieldIds].filter((id) => !selection.columns.includes(id)),
    records,
  };
}

// The lists, choices, and columns in the selection whose drafts were rejected, which wait until
// they are sent for approval again, and so hold up approving any draft that uses them.
export function rejectedAmong(
  selection: DraftSelection,
  lists: readonly List[],
  columns?: Columns,
): DraftSelection {
  const rejected = (draft: { state: string } | undefined) =>
    draft?.state === "rejected";
  const choices = choicesOf(lists);
  return {
    ...noDrafts(),
    lists: selection.lists.filter((id) =>
      rejected(lists.find((list) => list.id === id)?.draft),
    ),
    choices: selection.choices.filter((id) =>
      rejected(choices.find(({ choice }) => choice.id === id)?.choice.draft),
    ),
    columns: selection.columns.filter((id) =>
      rejected(columns?.fields.find((field) => field.id === id)?.draft),
    ),
    records: rejectedRecords(selection.records, columns?.records ?? []),
  };
}

// The drafts in the selection that use a rejected draft, so wait until it is sent for approval
// again: choices added to, and columns drawing on, a list whose addition was rejected, orders that
// place a choice or column whose addition was rejected, and people given one.
export function heldBack(
  selection: DraftSelection,
  lists: readonly List[],
  columns?: Columns,
): DraftSelection {
  const held = (one: Partial<DraftSelection>) =>
    draftTotal(
      rejectedAmong(
        usedDrafts({ ...noDrafts(), ...one }, lists, columns),
        lists,
        columns,
      ),
    ) > 0;
  return {
    ...noDrafts(),
    people: selection.people.filter((id) => held({ people: [id] })),
    choices: selection.choices.filter((id) => held({ choices: [id] })),
    orders: selection.orders.filter((id) => held({ orders: [id] })),
    columns: selection.columns.filter((id) => held({ columns: [id] })),
    records: selection.records.filter((ref) => held({ records: [ref] })),
  };
}

// The selection without the drafts in another.
export const without = (
  selection: DraftSelection,
  other: DraftSelection,
): DraftSelection => ({
  people: selection.people.filter((id) => !other.people.includes(id)),
  plannedHires: selection.plannedHires.filter(
    (id) => !other.plannedHires.includes(id),
  ),
  featureTeams: selection.featureTeams.filter(
    (id) => !other.featureTeams.includes(id),
  ),
  lists: selection.lists.filter((id) => !other.lists.includes(id)),
  choices: selection.choices.filter((id) => !other.choices.includes(id)),
  orders: selection.orders.filter((id) => !other.orders.includes(id)),
  columns: selection.columns.filter((id) => !other.columns.includes(id)),
  records: recordsWithout(selection.records, other.records),
});

// The drafts that use any in the selection, which must be rejected with them: the choices added to,
// the order of, and the columns drawing on, a list only drafted to be added; the orders that place
// such a choice, or column; the people and features given any of them; and the plan's records that
// use those records.
export function usingDrafts(
  selection: DraftSelection,
  lists: readonly List[],
  columns?: Columns,
): DraftSelection {
  const fields = columns?.fields ?? [];
  const choices = new Set<string>();
  const orders = new Set<string>();
  for (const list of lists) {
    const added = list.draft?.action === "created";
    if (added && selection.lists.includes(list.id)) {
      for (const choice of list.choices) {
        if (choice.draft?.action === "created") choices.add(choice.id);
      }
      if (list.orderDraft !== undefined) orders.add(list.id);
    }
    const placed = placedByOrder(list);
    if (
      placed.some((id) => selection.choices.includes(id) || choices.has(id))
    ) {
      orders.add(list.id);
    }
  }
  const fieldIds = new Set(
    fields
      .filter(
        ({ id, listId, draft }) =>
          draft?.action === "created" &&
          listId !== null &&
          selection.lists.includes(listId) &&
          addedList(lists, listId) &&
          !selection.columns.includes(id),
      )
      .map(({ id }) => id),
  );
  const rejecting = {
    choices: new Set([...selection.choices, ...choices]),
    columns: new Set([...selection.columns, ...fieldIds]),
  };
  // Only published drafts are decided, so only they must be rejected together.
  const published = ({ draft }: ValueHolder) =>
    draft !== undefined && draft.unpublished !== true;
  const usesRejected = (holder: ValueHolder) => {
    const used = usedByHolder(holder, lists, fields);
    return (
      used.columns.some((id) => rejecting.columns.has(id)) ||
      used.choices.some((id) => rejecting.choices.has(id))
    );
  };
  const people = (columns?.people ?? [])
    .filter(
      (person) =>
        published(person) &&
        !selection.people.includes(person.id) &&
        usesRejected(person),
    )
    .map(({ id }) => id);
  const nodes = columns?.records ?? [];
  const chosen = new Set(selection.records.map(recordKey));
  const holders = nodes
    .filter(
      (node) =>
        published(node) &&
        !chosen.has(recordKey(node.ref)) &&
        usesRejected(node),
    )
    .map(({ ref }) => ref);
  return {
    ...noDrafts(),
    people,
    choices: [...choices].filter((id) => !selection.choices.includes(id)),
    orders: [...orders].filter((id) => !selection.orders.includes(id)),
    columns: [...fieldIds],
    records: recordsJoined(
      holders,
      usingRecords(recordsJoined(selection.records, holders), nodes),
    ),
  };
}

// The selection with others added.
export const joined = (
  first: DraftSelection,
  second: DraftSelection,
): DraftSelection => ({
  people: [...new Set([...first.people, ...second.people])],
  plannedHires: [...new Set([...first.plannedHires, ...second.plannedHires])],
  featureTeams: [...new Set([...first.featureTeams, ...second.featureTeams])],
  lists: [...new Set([...first.lists, ...second.lists])],
  choices: [...new Set([...first.choices, ...second.choices])],
  orders: [...new Set([...first.orders, ...second.orders])],
  columns: [...new Set([...first.columns, ...second.columns])],
  records: recordsJoined(first.records, second.records),
});

// The drafts in a selection by name, for saying which others an approval includes.
export function draftNames(
  selection: DraftSelection,
  lists: readonly List[],
  fields: readonly Field[] = [],
  people: readonly Person[] = [],
  records: readonly RecordNode[] = [],
  featureTeams: readonly FeatureTeam[] = [],
): string[] {
  const names: string[] = [
    ...people
      .filter(({ id }) => selection.people.includes(id))
      .map((person) => decidedName(person.preferredName, person.draft)),
    ...people
      .filter(({ id }) => selection.plannedHires.includes(id))
      .map((hire) => decidedName(plannedHireName(hire, lists), hire.draft)),
  ];
  names.push(
    ...fields
      .filter(({ id }) => selection.columns.includes(id))
      .map((field) => decidedName(`the column ${field.name}`, field.draft)),
  );
  for (const list of lists) {
    if (selection.lists.includes(list.id)) {
      names.push(decidedName(`the list ${list.name}`, list.draft));
    }
    for (const choice of list.choices) {
      if (selection.choices.includes(choice.id)) {
        names.push(
          decidedName(
            `the choice ${choice.label} in ${list.name}`,
            choice.draft,
          ),
        );
      }
    }
    if (selection.orders.includes(list.id)) {
      names.push(`the new order for ${list.name}`);
    }
  }
  names.push(
    ...featureTeams
      .filter(({ id }) => selection.featureTeams.includes(id))
      .map((team) => decidedName(`the feature team ${team.name}`, team.draft)),
    ...recordNames(selection.records, records),
  );
  return names;
}

// Whether any draft in the selection waits for a rejected draft it depends on, so cannot be
// approved until that one is resubmitted. Every list, with its rejected drafts, is needed to tell.
export const waitsForRejected = (
  selection: DraftSelection,
  lists: readonly List[],
  columns?: Columns,
): boolean => draftTotal(heldBack(selection, lists, columns)) > 0;

// Whether two values are the same, a list holding the same items in the same order.
export const sameValue = (one: unknown, other: unknown): boolean =>
  Array.isArray(one) && Array.isArray(other)
    ? sameOrder(one, other)
    : one === other;

// A draft as its editor's change leaves it until the server answers: their own private change,
// waiting for approval, but for one a rejection gave back to them, which stays rejected, with its
// reason, until it is submitted.
export const editedDraft = (
  draft: Pick<DraftLike, "state" | "unpublished" | "reason"> | undefined,
): { state: DraftState; unpublished: true; reason?: string } =>
  draft?.unpublished === true
    ? {
        state: draft.state,
        unpublished: true,
        ...(draft.reason === undefined ? {} : { reason: draft.reason }),
      }
    : { state: "waiting", unpublished: true };

// The keys, of those given, whose values differ between a record as shown and as it is live.
export function differingKeys<Key extends string>(
  values: object,
  live: object,
  keys: readonly Key[],
): Key[] {
  const shownNow = new Map(Object.entries(values));
  const liveNow = new Map(Object.entries(live));
  return keys.filter((key) => !sameValue(shownNow.get(key), liveNow.get(key)));
}

// The latest of several drafts, by when each was last changed.
export function latestDraft<Draft extends { madeAt?: string | null }>(
  drafts: readonly [Draft, ...Draft[]],
): Draft;
export function latestDraft<Draft extends { madeAt?: string | null }>(
  drafts: readonly Draft[],
): Draft | undefined;
export function latestDraft<Draft extends { madeAt?: string | null }>(
  drafts: readonly Draft[],
): Draft | undefined {
  return drafts.reduce<Draft | undefined>(
    (one, other) =>
      one === undefined || (other.madeAt ?? "") > (one.madeAt ?? "")
        ? other
        : one,
    undefined,
  );
}

// Who a draft standing for several drafts, such as a row's for its parts', is credited to.
export function lastMaker(
  drafts: readonly {
    madeAt?: string | null;
    madeBy: string | null;
    madeAs?: string | null | undefined;
  }[],
): { madeBy: string | null; madeAs: string | null | undefined } {
  const last = latestDraft(drafts);
  return { madeBy: last?.madeBy ?? null, madeAs: last?.madeAs };
}

// Who changed each value of a row whose values several drafts change, such as a schedule's row its
// patterns' and releases' drafts change: whoever last changed a draft changing it.
export const creditedBy = (
  byKey: readonly {
    key: string;
    drafts: readonly { madeAt?: string | null; madeBy: string | null }[];
  }[],
): Record<string, string | null> =>
  Object.fromEntries(
    byKey.flatMap(({ key, drafts }) => {
      const last = latestDraft(drafts);
      return last === undefined ? [] : [[key, last.madeBy]];
    }),
  );

// Whether an Approver may decide a record's draft now: it waits, is published, and holds
// nothing the Approver's role can't see.
export const decidable = (record: {
  draft?:
    | {
        state: string;
        unpublished?: boolean | undefined;
        holdsUnseen?: true | undefined;
      }
    | undefined;
}): boolean =>
  record.draft?.state === "waiting" &&
  record.draft.unpublished !== true &&
  record.draft.holdsUnseen !== true;

// Why another approver must decide a draft holding details the role can't see.
export const unseenDetails = "This role can't see all of this draft's details";

// Why another approver must decide some drafts, if any of them is of a person, of a planned hire a
// fill holds, or of one of the plan's records, holding details the role can't see, as the reads
// mark them.
export function unseenDrafts(
  selection: Pick<DraftSelection, "people"> &
    Partial<Pick<DraftSelection, "plannedHires" | "records">>,
  people: readonly {
    id: string;
    draft?: { holdsUnseen?: true | undefined } | undefined;
  }[],
  records: readonly RecordNode[] = [],
): string | undefined {
  const asked = new Set([
    ...selection.people,
    ...(selection.plannedHires ?? []),
  ]);
  const askedRecords = new Set((selection.records ?? []).map(recordKey));
  return people.some(
    ({ id, draft }) => asked.has(id) && draft?.holdsUnseen === true,
  ) ||
    records.some(
      ({ ref, draft }) =>
        askedRecords.has(recordKey(ref)) && draft?.holdsUnseen === true,
    )
    ? unseenDetails
    : undefined;
}

// A record being added has no key until the server numbers it; no key has this number.
export const unsavedKeyNumber = 0;

// A draft as it is shown until the server has saved it, holding its live values.
export const pendingDraft = <Live>(
  action: "created" | "changed" | "deleted",
  live: Live,
) => ({
  action,
  changed: [] as string[],
  live,
  state: "waiting" as const,
  madeBy: null,
  madeAt: new Date().toISOString(),
  // A change is the user's own until submitted.
  unpublished: true as const,
  // Until the server has it, it has no maker to name and can't be published.
  saving: true as const,
});

// A record whose rejected draft has been sent for approval again, as it is shown until saved.
export function draftSentAgain<
  Rec extends { draft?: { reason?: string | undefined } | undefined },
>(record: Rec): Rec {
  if (record.draft === undefined) return record;
  const draft = { ...record.draft, state: "waiting" };
  delete draft.reason;
  return { ...record, draft };
}

// The user's own changes that go together, as the server links them, each the whole way along both
// ways: each change's group, by key, itself included, the same list for every change in a group.
export function linkedGroups(
  linked: ReadonlyMap<string, readonly string[]>,
): Map<string, string[]> {
  const groupOf = new Map<string, Set<string>>();
  const join = (one: string, other: string) => {
    const first = groupOf.get(one) ?? new Set([one]);
    const second = groupOf.get(other) ?? new Set([other]);
    if (first === second) return;
    const both = new Set([...first, ...second]);
    for (const key of both) groupOf.set(key, both);
  };
  for (const [key, others] of linked) {
    join(key, key);
    for (const other of others) join(key, other);
  }
  const lists = new Map<Set<string>, string[]>();
  return new Map(
    [...groupOf].map(([key, group]) => {
      const list = lists.get(group) ?? [...group];
      lists.set(group, list);
      return [key, list];
    }),
  );
}
