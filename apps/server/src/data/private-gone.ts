// SPDX-License-Identifier: Apache-2.0

// Discarding everyone's private changes to records that go away, or that only set back a published
// draft that does, by an approval, a rejection, a publish or an undo, each as its maker's own
// withdrawal, and having those begun over a draft that went without going live begin over the
// record as it is. Part of the data access layer.

import {
  type DataClasses,
  type DraftKind,
  draftKey,
  isDraftKind,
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
import { type Draft, type Recorded, same } from "./draft-records.ts";
import { chunksByKind } from "./draft-makers.ts";
import { takeOutOwnFields } from "./drafts.ts";
import { choiceExists, listExists } from "./list-state.ts";
import { seenByOthers } from "./private-conflicts.ts";
import { isRecordType } from "./records.ts";
import { type RecordsState, stateOf } from "./record-state.ts";
import { changeKey } from "./unpublished-uses.ts";
import {
  allocationParents,
  type OpenDraftChange,
  openDraftChanges,
  ownRows,
  parentsOf,
  readVersions,
  type Row,
  type Versions,
} from "./private-versions.ts";
import { isSpent, spentFields } from "./private-set-backs.ts";
import { rewritten } from "./private-approved.ts";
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

// The private changes to records that go away with records of a kind, without a draft of their
// own: a list's order and choices, a project's new milestones, and the allocations of a person or planned hire, or to a feature
// or activity, including those only their maker adds.
function changesGoingWith(
  reader: Transaction,
  recordType: string,
  ids: string[],
): (SQL | undefined)[] {
  if (recordType === "list") return changesToListsOf(reader, ids);
  if (recordType === "project") {
    return [
      and(
        eq(privateChanges.recordType, "milestone"),
        inArray(sql`${privateChanges.fields}->>'projectId'`, ids),
      ),
    ];
  }
  const field = allocationParents.get(recordType);
  return field === undefined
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
                // The field is one of the four an allocation's parents are in.
                // eslint-disable-next-line security/detect-object-injection
                .where(inArray(allocations[field], ids)),
            ),
            inArray(sql`${privateChanges.fields}->>${field}`, ids),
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

// Whether a row's record went between the versions before and now: it was there for everyone else
// and isn't, or only its maker adds it and a record it goes with went.
export function wentAway(before: Versions, now: Versions, row: Row): boolean {
  if (existsFor(before, row)) return !existsFor(now, row);
  return parentsOf(row).some(
    (parent) => existsFor(before, parent) && !existsFor(now, parent),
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

// Whether a maker now holds a private change's record as their own, or what it goes with, such as a
// rejected addition given back to its adder: it went for everyone else, but stays theirs.
const heldAsOwn = (own: ReadonlySet<string>, userId: string, row: Row) =>
  [row, ...parentsOf(row)].some((each) =>
    own.has(`${userId} ${each.recordType} ${each.recordId}`),
  );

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

// A step for a private change kept, given its maker's versions of the records now and before.
export type KeptStep = (
  transaction: Transaction,
  row: Row,
  versions: { now: Versions; before: Versions },
) => Promise<void>;

// Discards each maker's private changes, read before, to records there before and gone now, but to
// those they now hold as their own, and those with nothing left to do since the published draft they
// set back went. Each is their own withdrawal, seen only by them, as the role they last changed one
// of those records as. A maker is read only for a change to a record going, and withdrawing nothing
// writes nothing. Each change kept then takes the step given, if any.
export async function discardPrivateOfGone(
  transaction: Transaction,
  classes: DataClasses,
  before: PrivateBefore,
  own: ReadonlySet<string> = new Set(),
  kept?: KeptStep,
): Promise<void> {
  const withdrawing = [];
  for (const [userId, { all, versions }] of before) {
    const now = await readVersions(transaction, userId, all);
    const spent = new Set<string>();
    for (const row of await ownRows(transaction, userId)) {
      const { recordType, recordId } = row;
      const { published } = seenByOthers(now, row);
      const fields = spentFields(row, published);
      if (isSpent(row, published, fields)) {
        spent.add(changeKey(row));
        continue;
      }
      await kept?.(transaction, row, { now, before: versions });
      if (fields.length > 0 && isDraftKind(recordType)) {
        await takeOutOwnFields(
          transaction,
          userId,
          recordType,
          recordId,
          fields,
        );
      }
    }
    withdrawing.push({
      userId,
      versions,
      gone: all.filter(
        (row) =>
          spent.has(changeKey(row)) ||
          (wentAway(versions, now, row) && !heldAsOwn(own, userId, row)),
      ),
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

// A private change begun over values of a published draft that has since gone, rejected back to its
// maker or discarded, as if begun over the record as it now is, so submitting it asks about nothing
// nobody else changed. While a published draft stands, such as one rejected where it stands or
// changed by its maker, Submit is asked over it instead.
export function overGone(
  row: Row,
  gone: Draft | undefined,
  now: Draft | undefined,
  live: Recorded | undefined,
): Row {
  if (
    now !== undefined ||
    row.action !== "changed" ||
    gone?.action !== "changed"
  ) {
    return row;
  }
  const goneValues = new Map(Object.entries(gone.fields));
  const liveValues = new Map(Object.entries(live ?? {}));
  const begun = Object.entries(row.startedFrom).flatMap(([field, started]) =>
    goneValues.has(field) &&
    same(started, goneValues.get(field)) &&
    !same(started, liveValues.get(field) ?? null)
      ? [[field, liveValues.get(field) ?? null] as const]
      : [],
  );
  return begun.length === 0
    ? row
    : {
        ...row,
        startedFrom: { ...row.startedFrom, ...Object.fromEntries(begun) },
      };
}

// Has a private change begun over values of a published draft that has gone without going live
// begin over the record as it now is, as overGone sets out.
export const beginOverGone: KeptStep = async (transaction, row, versions) => {
  const { published, live } = seenByOthers(versions.now, row);
  const gone = seenByOthers(versions.before, row).published;
  await rewritten(transaction, row, overGone(row, gone, published, live));
};
