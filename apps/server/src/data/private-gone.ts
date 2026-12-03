// SPDX-License-Identifier: Apache-2.0

// Discarding everyone's private changes to records that go away, by an approval, a publish or an
// undo, each as its maker's own withdrawal. Part of the data access layer.

import {
  type DataClasses,
  type DraftKind,
  draftKey,
  type RecordType,
} from "@fathom/shared";
import {
  allocations,
  drafts,
  inChunks,
  listItems,
  privateChanges,
} from "@fathom/db";
import { and, eq, inArray, ne, or, type SQL, sql } from "drizzle-orm";
import { type Transaction } from "./changes.ts";
import { fieldExists } from "./column-state.ts";
import { type Draft } from "./draft-records.ts";
import { chunksByKind } from "./draft-makers.ts";
import { choiceExists, listExists } from "./list-state.ts";
import { isRecordType } from "./records.ts";
import { type RecordsState, stateOf } from "./record-state.ts";
import { changeKey } from "./unpublished-uses.ts";
import {
  type OpenDraftChange,
  openDraftChanges,
  ownRows,
  readVersions,
  type Row,
  type Versions,
} from "./private-versions.ts";
import { withdraw } from "./private-withdrawals.ts";
import { partOpenSets } from "./private-set-copies.ts";
import { reversed } from "./undo-records.ts";

export interface RecordRef {
  recordType: string;
  recordId: string;
}

// The private changes to a list's order and choices, live, drafted to be added, or only in a
// maker's own changes.
const changesToListsOf = (reader: Transaction, ids: string[]) => [
  and(
    eq(privateChanges.recordType, "list-item"),
    inArray(sql`${privateChanges.fields}->>'listId'`, ids),
  ),
  and(
    eq(privateChanges.recordType, "choice-order"),
    inArray(privateChanges.recordId, ids),
  ),
  and(
    eq(privateChanges.recordType, "list-item"),
    or(
      inArray(
        privateChanges.recordId,
        reader
          .select({ id: sql`${listItems.id}::text` })
          .from(listItems)
          .where(inArray(listItems.listId, ids)),
      ),
      inArray(
        privateChanges.recordId,
        reader
          .select({ id: drafts.recordId })
          .from(drafts)
          .where(
            and(
              eq(drafts.recordType, "list-item"),
              inArray(sql`${drafts.fields}->>'listId'`, ids),
            ),
          ),
      ),
    ),
  ),
];

const assignees = new Map<
  string,
  {
    column: typeof allocations.personId | typeof allocations.plannedHireId;
    field: "personId" | "plannedHireId";
  }
>([
  ["person", { column: allocations.personId, field: "personId" }],
  [
    "planned-hire",
    { column: allocations.plannedHireId, field: "plannedHireId" },
  ],
]);

// The private changes to records that go away with records of a kind, without a draft of their
// own: a list's order and choices, and the allocations of a person or planned hire, including those
// only their maker adds.
function changesGoingWith(
  reader: Transaction,
  recordType: string,
  ids: string[],
): (SQL | undefined)[] {
  if (recordType === "list") return changesToListsOf(reader, ids);
  const assignee = assignees.get(recordType);
  return assignee === undefined
    ? []
    : [
        and(
          eq(privateChanges.recordType, "allocation"),
          or(
            inArray(
              privateChanges.recordId,
              reader
                .select({ id: sql`${allocations.id}::text` })
                .from(allocations)
                .where(inArray(assignee.column, ids)),
            ),
            inArray(sql`${privateChanges.fields}->>${assignee.field}`, ids),
          ),
        ),
      ];
}

const added = (draft: Draft | undefined) => draft?.action === "created";

// Whether a record of each kind but the plan's records is there for everyone else, by its id.
const existsOfKind: Record<
  Exclude<DraftKind, RecordType>,
  (versions: Versions, id: string) => boolean
> = {
  person: ({ people }, id) =>
    people.live.has(id) || added(people.theirs.get(id)),
  "planned-hire": ({ hires }, id) =>
    hires.live.has(id) || added(hires.theirs.get(id)),
  "feature-team": ({ teams }, id) =>
    teams.live.has(id) || added(teams.theirs.get(id)),
  list: ({ theirs }, id) => listExists(theirs.lists, id),
  "choice-order": ({ theirs }, id) => listExists(theirs.lists, id),
  "list-item": ({ theirs }, id) => choiceExists(theirs.lists, id),
  field: ({ theirs }, id) => fieldExists(theirs.columns, id),
};

const existsOf = new Map<string, (versions: Versions, id: string) => boolean>(
  Object.entries(existsOfKind),
);

// Whether the record a private change is to is there for everyone else: live, or added by a
// published draft, even while a published draft waits to remove it. A row of a kind Fathom no
// longer has is there for nobody.
export function existsFor(versions: Versions, row: Row): boolean {
  const id = row.recordId;
  if (isRecordType(row.recordType)) {
    const kind = stateOf(versions.records.theirs, row.recordType);
    return kind.live.has(id) || added(kind.drafts.get(id));
  }
  return existsOf.get(row.recordType)?.(versions, id) ?? false;
}

// The record a row's record goes away with, for a choice or an allocation: its list, or its person
// or planned hire.
function parentOf(row: Row): Row | undefined {
  const named = (id: unknown) => (typeof id === "string" ? id : undefined);
  const { listId, personId, plannedHireId } = row.fields;
  const parent =
    row.recordType === "list-item"
      ? { recordType: "list", recordId: named(listId) }
      : row.recordType === "allocation"
        ? named(personId) === undefined
          ? { recordType: "planned-hire", recordId: named(plannedHireId) }
          : { recordType: "person", recordId: named(personId) }
        : undefined;
  return parent?.recordId === undefined
    ? undefined
    : { ...row, recordType: parent.recordType, recordId: parent.recordId };
}

// Whether a row's record went between the versions before and now: it was there for everyone else
// and isn't, or only its maker adds it and the record it goes with went.
export function wentAway(before: Versions, now: Versions, row: Row): boolean {
  if (existsFor(before, row)) return !existsFor(now, row);
  const parent = parentOf(row);
  return (
    parent !== undefined && existsFor(before, parent) && !existsFor(now, parent)
  );
}

// The versions everyone else saw, with no published draft removing the records given, so taking
// back a change to one returns it to the record as everyone last saw it, and records only the
// fields its maker changed, each at its own class. A record a published draft added keeps that
// draft, so its maker's withdrawal is of their own fields too.
export function withoutRemovals(
  versions: Versions,
  gone: readonly Row[],
): Versions {
  const keys = new Set(gone.map(changeKey));
  const drop = (kept: ReadonlyMap<string, Draft>, type: string) =>
    new Map(
      [...kept].filter(
        ([id, draft]) =>
          draft.action !== "deleted" || !keys.has(draftKey(type, id)),
      ),
    );
  const { lists, columns } = versions.theirs;
  return {
    ...versions,
    theirs: {
      lists: {
        ...lists,
        listDrafts: drop(lists.listDrafts, "list"),
        choiceDrafts: drop(lists.choiceDrafts, "list-item"),
      },
      columns: { ...columns, fieldDrafts: drop(columns.fieldDrafts, "field") },
    },
    people: {
      ...versions.people,
      theirs: drop(versions.people.theirs, "person"),
    },
    hires: {
      ...versions.hires,
      theirs: drop(versions.hires.theirs, "planned-hire"),
    },
    teams: {
      ...versions.teams,
      theirs: drop(versions.teams.theirs, "feature-team"),
    },
    records: {
      ...versions.records,
      theirs: Object.fromEntries(
        Object.entries(versions.records.theirs).map(([type, kind]) => [
          type,
          { ...kind, drafts: drop(kind.drafts, type) },
        ]),
      ) as RecordsState,
    },
  };
}

// The role a user last made any of the changes given as, from their changes in open change sets,
// oldest first; none when none of their open changes is to those records.
export function lastRoleFor(
  open: readonly OpenDraftChange[],
  rows: readonly Row[],
): string | null {
  const keys = new Set(rows.map(changeKey));
  return (
    open.filter((change) => keys.has(changeKey(change))).at(-1)?.madeAsRoleId ??
    null
  );
}

// Those of the records given whose published draft is of the action given.
export async function publishedDraftsOf(
  transaction: Transaction,
  action: Draft["action"],
  refs: readonly RecordRef[],
): Promise<RecordRef[]> {
  const found: RecordRef[] = [];
  for (const [recordType, chunks] of chunksByKind(refs)) {
    for (const chunk of chunks) {
      found.push(
        ...(await transaction
          .select({ recordType: drafts.recordType, recordId: drafts.recordId })
          .from(drafts)
          .where(
            and(
              eq(drafts.action, action),
              eq(drafts.recordType, recordType),
              inArray(drafts.recordId, chunk),
            ),
          )),
      );
    }
  }
  return found;
}

// Each maker's private changes, with the versions they make, read before a change that may take
// some of the records they change away.
export type PrivateBefore = ReadonlyMap<
  string,
  { all: Row[]; versions: Versions }
>;

// Reads, before the records given go, the private changes of everyone, but the user excepted, who
// changes any of them, or any record that may go with them.
export async function readPrivateBefore(
  transaction: Transaction,
  going: readonly RecordRef[],
  except?: string,
): Promise<PrivateBefore> {
  const users = new Set<string>();
  // One query reads them all, unless the records going are too many for one.
  for (const chunk of inChunks([...going])) {
    const found = await transaction
      .selectDistinct({ userId: privateChanges.userId })
      .from(privateChanges)
      .where(
        and(
          except === undefined ? undefined : ne(privateChanges.userId, except),
          or(
            ...chunksByKind(chunk).flatMap(([recordType, chunks]) => {
              const ids = chunks.flat();
              return [
                and(
                  eq(privateChanges.recordType, recordType),
                  inArray(privateChanges.recordId, ids),
                ),
                ...changesGoingWith(transaction, recordType, ids),
              ];
            }),
          ),
        ),
      );
    for (const { userId } of found) users.add(userId);
  }
  const makers = new Map<string, { all: Row[]; versions: Versions }>();
  for (const userId of users) {
    const all = await ownRows(transaction, userId);
    makers.set(userId, {
      all,
      versions: await readVersions(transaction, userId, all),
    });
  }
  return makers;
}

// Discards each maker's private changes, read before, to records there before and gone now, as
// their own withdrawal, seen only by them, as the role they last changed one of those records as.
// A maker is read only for a change to a record going, and withdrawing nothing writes nothing.
export async function discardPrivateOfGone(
  transaction: Transaction,
  classes: DataClasses,
  before: PrivateBefore,
): Promise<void> {
  const withdrawing = [];
  for (const [userId, { all, versions }] of before) {
    const now = await readVersions(transaction, userId, all);
    withdrawing.push({
      userId,
      versions,
      gone: all.filter((row) => wentAway(versions, now, row)),
    });
  }
  // A maker with nothing gone has nothing to withdraw.
  for (const { userId, versions, gone } of withdrawing.filter(
    (maker) => maker.gone.length > 0,
  )) {
    const roleId = lastRoleFor(
      await openDraftChanges(transaction, userId),
      gone,
    );
    const ofGone = await partOpenSets(transaction, userId, gone);
    // A record whose withdrawal has no field to take back, such as an order now the same as
    // everyone's, takes back each of the maker's changes to it instead, so it is still named.
    await withdraw(
      transaction,
      { userId, roleId },
      withoutRemovals(versions, gone),
      [
        {
          kind: "gone",
          rows: gone,
          otherwise: (row) =>
            reversed(
              ofGone.filter((change) => changeKey(change) === changeKey(row)),
            ).map((change) => ({ ...change, draft: true })),
        },
      ],
      classes,
    );
  }
}
