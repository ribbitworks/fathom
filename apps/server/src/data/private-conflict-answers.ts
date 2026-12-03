// SPDX-License-Identifier: Apache-2.0

// Publishing private changes over fields and records someone else changed meanwhile, with the
// clashes and the user's answers to them. Part of the data access layer.

import {
  type BlindField,
  type DraftKind,
  type PrivateConflict,
  type Resolution,
} from "@fathom/shared";
import { changes, changeSets } from "@fathom/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import { type Actor } from "../access.ts";
import { RequestError } from "../errors.ts";
import { type StoredChange, type Transaction } from "./changes.ts";
import { shownChanges } from "./change-history.ts";
import { draftMakers, type Maker } from "./draft-makers.ts";
import type { Recorded } from "./draft-records.ts";
import { peopleDaysOf, withOwnDays } from "./feature-team-later.ts";
import { readColumnTables, showsChange } from "./history-visibility.ts";
import {
  askedAbout,
  blindField,
  isBlind,
  liveMaker,
  otherMaker,
  type SideSeen,
  sideSeen,
} from "./private-asking.ts";
import {
  clashesIn,
  clashKey,
  type RecordClash,
  type Seen,
  seenByOthers,
  type Unresolved,
  valuesReplaced,
} from "./private-conflicts.ts";
import { losesHidden } from "./linked-people.ts";
import { hiddenInClashes, withLinksMerged } from "./private-link-merges.ts";
import { type AsShown, resolved } from "./private-resolutions.ts";
import { giveUp } from "./private-give-ups.ts";
import { beganAt } from "./private-removals.ts";
import {
  ownRows,
  readVersions,
  type Row,
  subjectOf,
  type Versions,
} from "./private-versions.ts";
import { changeKey } from "./unpublished-uses.ts";

// The refusal answers each clash the role sees, so the page can show both sides and ask, the changes
// that would publish, and what they would give up.
class PrivateConflictsError extends RequestError {
  constructor(
    conflicts: PrivateConflict[],
    going: string[],
    givenUp: BlindField[],
  ) {
    super(
      409,
      "Someone else changed some of these since they were made; choose which to keep, then publish again",
      {
        details: {
          conflicts,
          going,
          ...(givenUp.length > 0 ? { givenUp } : {}),
        },
      },
    );
  }
}

// The change from the value a field started from to another, as the history would record it. It is
// recorded as General, so it is shown as sensitive as its field is now, which the history checks
// beside the tier recorded.
const changeTo = (
  row: Row,
  field: string,
  was: unknown,
  value: unknown,
  peopleDays: StoredChange["peopleDays"] = null,
): StoredChange => ({
  id: 0,
  changeSetId: "",
  recordType: row.recordType,
  recordId: row.recordId,
  action: "changed",
  field,
  tier: "general",
  oldValue: was,
  newValue: value,
  draft: true,
  keepsDraft: false,
  takesBack: null,
  peopleDays,
});

const recordKey = (kind: string, id: string) => JSON.stringify([kind, id]);

type Shows = ReturnType<typeof showsChange>;

// A token for each clash's other side as the role is shown it: the change set that last made that
// side, of the published changes the role sees, so it reveals nothing of any value and changes only
// when that side does.
async function readTokens(
  transaction: Transaction,
  clashes: readonly Unresolved[],
  shows: Shows,
): Promise<(each: Unresolved) => string> {
  const published = await transaction
    .select({
      recordType: changes.recordType,
      recordId: changes.recordId,
      field: changes.field,
      action: changes.action,
      tier: changes.tier,
      changeSetId: changes.changeSetId,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        eq(changeSets.private, false),
        inArray(
          changes.recordId,
          clashes.map(({ row }) => row.recordId),
        ),
      ),
    )
    .orderBy(asc(changes.id));
  return (each) => {
    const { kind, row } = each;
    const sides = published.filter(
      (change) =>
        change.recordType === kind &&
        change.recordId === row.recordId &&
        shows(change) &&
        ("conflict" in each
          ? change.field === each.conflict.field
          : each.clash.removedBy === "theirs"
            ? change.action === "deleted"
            : each.clash.fields.includes(change.field)),
    );
    return sides.at(-1)?.changeSetId ?? "none";
  };
}

// Who changed the published drafts of the records given, of the changes the actor may see by the
// history's rules, read once for each kind.
async function publishedMakers(
  transaction: Transaction,
  unresolved: readonly Unresolved[],
  actor: Actor,
  shows: Shows,
): Promise<Map<string, Maker>> {
  const byKind = new Map<DraftKind, Set<string>>();
  for (const { row, kind } of unresolved) {
    byKind.set(kind, (byKind.get(kind) ?? new Set()).add(row.recordId));
  }
  const found = new Map<string, Maker>();
  for (const [kind, ids] of byKind) {
    const makers = await draftMakers(
      transaction,
      kind,
      [...ids],
      (field, tier, recordId) =>
        shows({ recordType: kind, recordId, field, tier }),
      actor,
      new Set(),
    );
    for (const [id, maker] of makers) found.set(recordKey(kind, id), maker);
  }
  return found;
}

// A side of a clash, or a field of a private change, by a key that names it.
const sideKey = (each: Unresolved, side: string) =>
  JSON.stringify([clashKey(each), side]);
const ownKey = (row: Row, field: string) =>
  JSON.stringify([row.recordType, row.recordId, "own", field]);

// The changes the history is asked to show for each clash, by key: a field's change from the value
// both started from to each side; for a whole record, each field changed since the user's removal
// began, and each field of the user's own change.
function changesShownFor(
  each: Unresolved,
  { live, published }: Seen,
): [string, StoredChange][] {
  const { row } = each;
  if ("conflict" in each) {
    const { field, was, mine, theirs } = each.conflict;
    // With the days a feature team's sides give people, which decide who may be told of them.
    const ownDays = (fields: Recorded | undefined) =>
      withOwnDays({ ...live, ...fields }, live);
    const started = ownDays({ ...row.fields, ...row.startedFrom });
    const daysTo = (fields: Recorded | undefined) =>
      each.kind === "feature-team"
        ? peopleDaysOf(field, started, ownDays(fields), live).peopleDays
        : undefined;
    return [
      [
        sideKey(each, "mine"),
        changeTo(row, field, was, mine, daysTo(row.fields)),
      ],
      [
        sideKey(each, "theirs"),
        changeTo(row, field, was, theirs, daysTo(published?.fields)),
      ],
    ];
  }
  const values = new Map(Object.entries(row.fields));
  const started = new Map(Object.entries(row.startedFrom));
  return [
    ...each.clash.fields.map((field): [string, StoredChange] => [
      sideKey(each, `since ${field}`),
      changeTo(row, field, started.get(field), null),
    ]),
    ...[...started].map(([field, was]): [string, StoredChange] => [
      ownKey(row, field),
      changeTo(row, field, was, values.get(field)),
    ]),
  ];
}

// What the role sees of each clash, by the history's rules: the token for its other side, its
// sides, whether it is blind, and, of a private change, the fields it no longer sees.
async function asShownTo(
  transaction: Transaction,
  actor: Actor,
  clashes: readonly Unresolved[],
  seenOf: (row: Row) => Seen,
) {
  const tables = await readColumnTables(
    transaction,
    clashes
      .filter(({ kind }) => kind === "field")
      .map(({ row }) => row.recordId),
  );
  const shows = showsChange(actor, tables);
  const asked = clashes.flatMap((each) =>
    changesShownFor(each, seenOf(each.row)),
  );
  const shownChange = await shownChanges(
    transaction,
    actor,
    asked.map(([, change]) => change),
    tables,
  );
  const shown = new Map(
    asked
      .filter(([, change]) => shownChange.has(change))
      .map(([key, change]) => [key, shownChange.get(change)]),
  );
  // Whether the role sees a whole record's clash: its kind, and, for the user's own removal, every
  // field changed since it began, so a removal never takes away a change the role can't see.
  const recordSeen = (each: Unresolved & { clash: RecordClash }): SideSeen =>
    shows({
      recordType: each.kind,
      recordId: each.row.recordId,
      field: "",
      tier: "general",
    }) &&
    each.clash.fields.every((field) =>
      shown.has(sideKey(each, `since ${field}`)),
    )
      ? "unshown"
      : "unseen";
  const sides = (each: Unresolved) =>
    "conflict" in each
      ? {
          mine: sideSeen(shown, sideKey(each, "mine")),
          theirs: sideSeen(shown, sideKey(each, "theirs")),
        }
      : { mine: recordSeen(each), theirs: recordSeen(each) };
  const replaced = (each: Unresolved) => valuesReplaced(each, seenOf(each.row));
  const hiddenIn = await hiddenInClashes(transaction, actor, clashes, seenOf);
  // In a column taking one, keeping either side may take away, or bring back, someone hidden. A
  // removal started over the links there when it began, so can only take away those since.
  const changesHidden = (each: Unresolved) =>
    replaced(each).some(
      ({ mine, theirs }) =>
        losesHidden(mine, theirs, hiddenIn(each)) ||
        ("conflict" in each && losesHidden(theirs, mine, hiddenIn(each))),
    );
  const asShown: AsShown = {
    token: await readTokens(transaction, clashes, shows),
    unseenFields: (row) =>
      new Set(
        Object.keys(row.startedFrom).filter(
          (field) => !shown.has(ownKey(row, field)),
        ),
      ),
    blind: (each) => isBlind(sides(each)) || changesHidden(each),
  };
  return { shows, sides, asShown };
}

// The private changes going, as they publish once the sides kept are applied, with the versions they
// make and what was given up unseen, refusing them all while a clash the user's role sees has no
// side kept. A field or record the role no longer sees is given up rather than asked about, so
// nobody overwrites what they can't see. A change left with nothing of its own publishes nothing.
export async function withValuesKept(
  transaction: Transaction,
  actor: Actor,
  versionsRead: Versions,
  going: readonly Row[],
  resolutions: readonly Resolution[],
  // What was given up before this, which the answer names too.
  before: readonly BlindField[],
): Promise<{ versions: Versions; rows: Row[]; givenUp: BlindField[] }> {
  const { versions, rows } = await withLinksMerged(
    transaction,
    actor,
    versionsRead,
    going,
  );
  const seenOf = (row: Row) => seenByOthers(versions, row);
  const clashes = clashesIn(rows, seenOf);
  if (clashes.length === 0) {
    return { versions, rows: [...rows], givenUp: [...before] };
  }
  const { shows, sides, asShown } = await asShownTo(
    transaction,
    actor,
    clashes,
    seenOf,
  );
  const settled = resolved(rows, seenOf, resolutions, asShown);
  const blind = [
    ...before,
    ...clashes
      .filter(asShown.blind)
      .map((each) => blindField(each, subjectOf(versions, each.row, actor))),
  ];
  if (settled.unresolved.length > 0) {
    // Every clash is named, those with a side kept too, so the page asks about what stands now.
    const asked = clashes.filter((each) => !asShown.blind(each));
    const makers = await publishedMakers(transaction, asked, actor, shows);
    const began = await beganAt(
      transaction,
      actor.user.id,
      asked.map(({ row }) => row.recordId),
    );
    throw new PrivateConflictsError(
      asked.map((each) => {
        const { kind, row } = each;
        const live = liveMaker(seenOf(row).liveSince, (change) =>
          shows({ recordType: kind, recordId: row.recordId, ...change }),
        );
        return askedAbout(
          each,
          subjectOf(versions, row, actor),
          sides(each),
          otherMaker(
            each,
            makers.get(recordKey(kind, row.recordId)),
            began.get(changeKey(row)),
            live,
          ),
          asShown.token(each),
        );
      }),
      resolved(rows, seenOf, [], asShown).rows.flatMap(({ row, publishing }) =>
        publishing === undefined ? [] : [changeKey(row)],
      ),
      blind,
    );
  }
  const givenUp = settled.rows.filter(
    ({ givenUp: fields, whole }) => whole || fields.size > 0,
  );
  if (givenUp.length === 0) {
    return { versions, rows: [...rows], givenUp: blind };
  }
  await giveUp(transaction, actor, versions, givenUp);
  const publishing = new Set(
    settled.rows.flatMap(({ publishing: row }) =>
      row === undefined ? [] : [changeKey(row)],
    ),
  );
  const all = await ownRows(transaction, actor.user.id);
  return {
    versions: await readVersions(transaction, actor.user.id, all),
    rows: all.filter((row) => publishing.has(changeKey(row))),
    givenUp: blind,
  };
}
