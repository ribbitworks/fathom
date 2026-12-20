// SPDX-License-Identifier: Apache-2.0

// Publishing private changes over fields and records someone else changed meanwhile, with the
// clashes and the user's answers to them. Part of the data access layer.

import {
  type BlindField,
  draftKey,
  type PrivateConflict,
  seesField,
} from "@fathom/shared";
import { changes, changeSets } from "@fathom/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import { type Actor, seesSensitivity } from "../access.ts";
import { RequestError } from "../errors.ts";
import { type StoredChange, type Transaction } from "./changes.ts";
import { shownChanges } from "./change-history.ts";
import { detailOfField } from "./dated-fields.ts";
import { currentDaysOf } from "./dated-values.ts";
import { liveOnOwnDays, readPlansFor } from "./private-planned.ts";
import { publishedMakers } from "./draft-makers.ts";
import type { Recorded } from "./draft-records.ts";
import { peopleDaysOf } from "./feature-team-later.ts";
import { readColumnTables, showsChange } from "./history-visibility.ts";
import {
  askedAbout,
  blindField,
  type ChoiceSeen,
  clashesSeen,
  isBlind,
  liveMaker,
  otherMaker,
  type SideSeen,
  sideSeen,
} from "./private-asking.ts";
import {
  choiceOf,
  clashesIn,
  conflictOver,
  type RecordClash,
  type Seen,
  seenByOthers,
  type Sides,
  sidesOf,
  type Unresolved,
  valuesReplaced,
} from "./private-conflicts.ts";
import { losesHidden } from "./linked-people.ts";
import { hiddenInClashes, withLinksMerged } from "./private-link-merges.ts";
import {
  type AsShown,
  resolved,
  type SidesKept,
} from "./private-resolutions.ts";
import { personTier } from "./person-tiers.ts";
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
import type { TableColumns } from "./values.ts";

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
      "Someone else changed some of these since. Choose which to keep, then submit again.",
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
// recorded as General unless given a tier, so it is shown as sensitive as its field is now, which the
// history checks beside the tier recorded.
const changeTo = (
  row: Row,
  field: string,
  was: unknown,
  value: unknown,
  {
    tier = "general",
    peopleDays = null,
    changeSetId = "",
  }: Partial<Pick<StoredChange, "tier" | "peopleDays" | "changeSetId">> = {},
): StoredChange => ({
  id: 0,
  changeSetId,
  recordType: row.recordType,
  recordId: row.recordId,
  action: "changed",
  field,
  tier,
  oldValue: was,
  newValue: value,
  draft: true,
  keepsDraft: false,
  takesBackOwn: false,
  takesBack: null,
  peopleDays,
});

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
          ? sidesOf(each.conflict).some(({ field }) => field === change.field)
          : each.clash.removedBy === "theirs"
            ? change.action === "deleted"
            : each.clash.fields.includes(change.field)),
    );
    return sides.at(-1)?.changeSetId ?? "none";
  };
}

// A side of a clash, or a field of a private change, by a key that names it.
const sideKey = (each: Unresolved, side: string) =>
  JSON.stringify([each.kind, each.row.recordId, side]);
const ownKey = (row: Row, field: string) =>
  JSON.stringify([row.recordType, row.recordId, "own", field]);

// The changes the history is asked to show for each clash, by key: a field's change from the value
// both started from to each side; for a whole record, each field changed since the user's removal
// began, and each field of the user's own change.
function changesShownFor(
  each: Unresolved,
  { live, published }: Seen,
  actor: Actor,
  columns: TableColumns,
): [string, StoredChange][] {
  const { row } = each;
  if ("conflict" in each) {
    // A manager or value from a later day is in the class of plans, whichever side plans it.
    const tierOf =
      each.kind === "person"
        ? personTier(
            columns,
            [{}, row.startedFrom, row.fields, published?.fields].map(
              (fields) => ({ ...live, ...fields }),
            ),
          )
        : () => "general";
    // With the days a feature team's sides give people, which decide who may be told of them.
    const ownDays = (fields: Recorded | undefined) => ({ ...live, ...fields });
    const started = ownDays({ ...row.fields, ...row.startedFrom });
    const daysTo = (field: string, fields: Recorded | undefined) =>
      each.kind === "feature-team" && !seesField(actor, "featureTeamDates")
        ? peopleDaysOf(field, started, ownDays(fields), live)
        : {};
    return choiceOf(each.conflict).flatMap(
      ({ field, was, mine, theirs }): [string, StoredChange][] => [
        [
          sideKey(each, `mine ${field}`),
          // Each side as a change of its own, so the values it goes with, such as a cycle's
          // schedule, are found on the same side.
          changeTo(row, field, was, mine, {
            changeSetId: "mine",
            tier: tierOf(field),
            ...daysTo(field, row.fields),
          }),
        ],
        [
          sideKey(each, `theirs ${field}`),
          changeTo(row, field, was, theirs, {
            changeSetId: "theirs",
            tier: tierOf(field),
            ...daysTo(field, published?.fields),
          }),
        ],
      ],
    );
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
  columns: TableColumns,
  found: readonly Unresolved[],
  seenOf: (row: Row) => Seen,
) {
  const tables = await readColumnTables(
    transaction,
    found.filter(({ kind }) => kind === "field").map(({ row }) => row.recordId),
  );
  const shows = showsChange(actor, tables);
  const asked = found.flatMap((each) =>
    changesShownFor(each, seenOf(each.row), actor, columns),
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
  const sidesShown = (each: Unresolved, { field }: Sides) => ({
    mine: sideSeen(shown, sideKey(each, `mine ${field}`)),
    theirs: sideSeen(shown, sideKey(each, `theirs ${field}`)),
  });
  const { clashes, blindTo, following } = clashesSeen(
    found,
    (each, side) => isBlind(sidesShown(each, side)),
    seenOf,
  );
  const sides = (each: Unresolved): ChoiceSeen =>
    "conflict" in each
      ? {
          ...sidesShown(each, each.conflict),
          beside: (each.conflict.beside ?? []).map((side) =>
            sidesShown(each, side),
          ),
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
    blind: (each) =>
      blindTo.has(each) || isBlind(sides(each)) || changesHidden(each),
    clashes,
    following,
  };
  return { shows, sides, asShown };
}

// The clashes found, with the day each live value of a person's that changes over time took effect,
// where the user chose a day for it, since the person's record doesn't hold it. One whose sides are
// then the same asks nothing. A role that doesn't see past values is asked all the same, since not
// asking would tell it the day.
async function withLiveDays(
  transaction: Transaction,
  actor: Actor,
  { today, dataClasses }: TableColumns,
  found: readonly Unresolved[],
  seenOf: (row: Row) => Seen,
): Promise<Unresolved[]> {
  const lacksDay = ({ field, mine, theirs }: Sides) =>
    detailOfField(field) !== field && mine !== null && theirs === null;
  const dated = found.filter(
    (each) =>
      "conflict" in each &&
      each.kind === "person" &&
      each.conflict.state === "live" &&
      sidesOf(each.conflict).some(lacksDay),
  );
  if (dated.length === 0 || !seesSensitivity(actor, dataClasses.pastValues)) {
    return [...found];
  }
  const days = await currentDaysOf(
    transaction,
    dated.map(({ row }) => row.recordId),
    today,
  );
  return found.flatMap((each): Unresolved[] => {
    if (!("conflict" in each) || !dated.includes(each)) return [each];
    const own = days.get(each.row.recordId);
    const sides = choiceOf(each.conflict).map((side) =>
      lacksDay(side)
        ? { ...side, theirs: own?.get(detailOfField(side.field)) ?? null }
        : side,
    );
    return conflictOver(sides, seenOf(each.row).published).map((conflict) => ({
      ...each,
      conflict,
    }));
  });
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
  resolutions: SidesKept,
  // What was given up before this, which the answer names too.
  before: readonly BlindField[],
): Promise<{ versions: Versions; rows: Row[]; givenUp: BlindField[] }> {
  const { versions, rows } = await withLinksMerged(
    transaction,
    actor,
    versionsRead,
    going,
  );
  const plans = await readPlansFor(
    transaction,
    rows,
    versions.people.columns.today,
  );
  // A value someone else had approved for the later day the change plans its own from counts as
  // theirs, as one changed today does.
  const seenOf = (row: Row): Seen => {
    const seen = seenByOthers(versions, row);
    const planned = plans.get(row.recordId);
    return planned === undefined
      ? seen
      : { ...seen, live: liveOnOwnDays(seen.live, row, planned) };
  };
  const found = await withLiveDays(
    transaction,
    actor,
    versions.people.columns,
    clashesIn(rows, seenOf),
    seenOf,
  );
  if (found.length === 0) {
    return { versions, rows: [...rows], givenUp: [...before] };
  }
  const { shows, sides, asShown } = await asShownTo(
    transaction,
    actor,
    versions.people.columns,
    found,
    seenOf,
  );
  const { clashes } = asShown;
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
    const makers = await publishedMakers(
      transaction,
      actor,
      asked.map(({ kind, row }) => ({
        recordType: kind,
        recordId: row.recordId,
      })),
      (kind) => (field, tier, recordId) =>
        shows({ recordType: kind, recordId, field, tier }),
    );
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
            makers.get(draftKey(kind, row.recordId)),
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
