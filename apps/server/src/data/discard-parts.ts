// SPDX-License-Identifier: Apache-2.0

// Which changes in a discard took back their maker's own private change, and what undoing the
// discard puts back for everyone and what it puts back as private.

import type { PeopleDays } from "@fathom/db";
import { mostSensitive, type Tier } from "@fathom/shared";
import {
  type Draft,
  drafted,
  holdsWholeDraft,
  type Recorded,
  rejectedField,
  same,
} from "./draft-records.ts";
import { daysIn, recordType as teamType } from "./feature-team-records.ts";

// A maker's private change to a record as the discard found it: what it does, and the fields it
// stood over the submitted draft with, by the values they started from.
export interface OwnChange {
  recordType: string;
  recordId: string;
  action: string;
  startedFrom: Readonly<Record<string, unknown>>;
}

// A change a discard made, as far as telling whose part of the draft it took away.
export interface DiscardChange {
  recordType: string;
  recordId: string;
  action: "created" | "changed" | "deleted";
  field: string;
  oldValue: unknown;
  newValue: unknown;
  takesBackOwn?: boolean;
  peopleDays?: PeopleDays | null;
}

// A record's submitted draft just before the discard: what it does, and the values it holds.
export interface SubmittedDraft {
  action: DiscardChange["action"];
  fields: Readonly<Record<string, unknown>>;
}

// The key a record's submitted draft is found by.
export const discardRecordKey = ({
  recordType,
  recordId,
}: Pick<DiscardChange, "recordType" | "recordId">): string =>
  `${recordType} ${recordId}`;

// What a change in a discard does to its record, taking away a draft that does the action given.
const discarding: Readonly<
  Record<DiscardChange["action"], DiscardChange["action"]>
> = {
  created: "deleted",
  deleted: "created",
  changed: "changed",
};

// The days the history keeps beside the submitted value of a team's lead, which are that draft's own
// rather than those of the change that hid it, so a later lead is told only to those who see days.
function daysUnder(
  { field, peopleDays }: DiscardChange,
  { fields }: SubmittedDraft,
): Pick<DiscardChange, "peopleDays"> {
  if (field !== "leadId") return {};
  const days = { old: daysIn(fields.leadFrom), new: peopleDays?.new ?? {} };
  return {
    peopleDays: Object.values(days).every(
      (given) => Object.keys(given).length === 0,
    )
      ? null
      : { ...peopleDays, ...days },
  };
}

// Whether a maker's private change holds a field, over the submitted draft under it, if any.
const holdsField = (
  change: OwnChange,
  under: SubmittedDraft | undefined,
  field: string,
): boolean =>
  holdsWholeDraft(change, under?.action) ||
  Object.hasOwn(change.startedFrom, field);

// The changes a discard records, given those it made, its maker's private changes and the submitted
// drafts under them, by record, just before it. A change taking back the maker's own is marked so;
// where the submitted draft also held the field, another change keeps the value it held, which the
// maker's own hid, so undoing the discard can put both back, unless the discard leaves that value.
// A change already marked is as given.
export function withOwnMarked<Change extends DiscardChange>(
  made: readonly Change[],
  own: readonly OwnChange[],
  submitted: ReadonlyMap<string, SubmittedDraft>,
): (Change & { takesBackOwn?: boolean })[] {
  const owned = new Map(
    own.map((change) => {
      const under = submitted.get(discardRecordKey(change));
      const isOwn = (field: string) => holdsField(change, under, field);
      return [discardRecordKey(change), { isOwn, under }];
    }),
  );
  return made.flatMap((change) => {
    const found = owned.get(discardRecordKey(change));
    if (found === undefined || change.takesBackOwn === true) return [change];
    const { isOwn, under } = found;
    if (!isOwn(change.field)) {
      // Their own change of the day alone hid the day of the lead it left.
      return under !== undefined && isOwn("leadFrom")
        ? [{ ...change, ...daysUnder(change, under) }]
        : [change];
    }
    return [
      { ...change, takesBackOwn: true as const },
      ...(under !== undefined &&
      (under.action === "deleted" ||
        (Object.hasOwn(under.fields, change.field) &&
          !same(under.fields[change.field], change.newValue)))
        ? [
            {
              ...change,
              action: discarding[under.action],
              oldValue:
                under.action === "deleted" ? null : under.fields[change.field],
              ...daysUnder(change, under),
            },
          ]
        : []),
    ];
  });
}

// The changes to record beside those a discard made, of the days a feature team's submitted draft gives
// its lead where the maker's own change took the day away: the discard itself changed no day, but
// without these undoing it would put the lead back from today.
export function daysHidden<Change extends DiscardChange & { tier: string }>(
  made: readonly Change[],
  own: readonly OwnChange[],
  submitted: ReadonlyMap<string, SubmittedDraft>,
  tierOf: (field: string) => Tier,
): (Change & { takesBackOwn: boolean })[] {
  return own.flatMap((change) => {
    const key = discardRecordKey(change);
    const under = submitted.get(key);
    const ofTeam = made.filter((one) => discardRecordKey(one) === key);
    const [first] = ofTeam;
    if (
      change.recordType !== teamType ||
      under === undefined ||
      first === undefined
    ) {
      return [];
    }
    const held = new Map(Object.entries(under.fields));
    return ["leadFrom", "hireLeadFrom"]
      .filter(
        (field) =>
          Object.keys(daysIn(held.get(field))).length > 0 &&
          holdsField(change, under, field) &&
          !ofTeam.some((one) => one.field === field),
      )
      .flatMap((field) => {
        const days = held.get(field);
        const row = { ...first, field, tier: tierOf(field), peopleDays: null };
        return [
          {
            ...row,
            oldValue: null,
            newValue: days,
            takesBackOwn: true,
          },
          {
            ...row,
            action: discarding[under.action],
            oldValue: days,
            newValue: null,
            takesBackOwn: false,
          },
        ];
      });
  });
}

// The changes to record beside those a discard made, marked as withOwnMarked marks them, of the
// rejection each of its maker's private changes it takes back was given back with: the reason, as
// sensitive as the most sensitive change taking it back, so undoing the discard gives the change back
// rejected. A record whose private change the discard keeps, or that already holds a rejection's
// change, has none.
export function rejectionsTaken<
  Change extends DiscardChange & { tier: string },
>(
  marked: readonly Change[],
  own: readonly (OwnChange & { reason: string | null })[],
): (Change & { takesBackOwn: boolean })[] {
  return own.flatMap(({ reason, ...change }) => {
    const key = discardRecordKey(change);
    const ofRecord = marked.filter(
      (one) => one.takesBackOwn === true && discardRecordKey(one) === key,
    );
    const [first] = ofRecord;
    if (
      reason === null ||
      first === undefined ||
      marked.some(
        (one) => one.field === rejectedField && discardRecordKey(one) === key,
      )
    ) {
      return [];
    }
    return [
      {
        ...first,
        action: "changed" as const,
        field: rejectedField,
        tier: mostSensitive(ofRecord.map(({ tier }) => tier as Tier)),
        oldValue: reason,
        newValue: null,
        peopleDays: null,
        takesBackOwn: true,
      },
    ];
  });
}

// The record as the published draft under the viewer's private change makes it, if there is one.
export const publishedUnder = (
  live: Recorded | undefined,
  draft: Draft | undefined,
): Recorded | undefined =>
  draft?.shared === undefined ? undefined : drafted(live, draft.shared);

// The changes a discard records of a record, made from the version its maker was shown by the kind's
// own rule, with a change for each value of the published draft their private change had set back to
// what the discard leaves: from their own value, that same one, so the history tells of it and
// undoing the discard puts the published value back for everyone, and theirs over it.
export function withSetBack<
  Made extends Pick<DiscardChange, "field" | "oldValue" | "newValue">,
>(
  changesFrom: (from: Recorded | undefined) => Made[],
  shown: Recorded | undefined,
  published: Recorded | undefined,
): Made[] {
  const made = changesFrom(shown);
  if (shown === undefined || published === undefined) return made;
  const fields = new Set(made.map(({ field }) => field));
  return [
    ...made,
    ...changesFrom({ ...shown, ...published })
      .filter(({ field }) => !fields.has(field))
      .map((change) => ({ ...change, oldValue: change.newValue })),
  ];
}

// What undoing a discard puts back: for everyone, at once, the submitted draft it took away, and
// as the undoer's private change, what was their own. Their own goes over the submitted draft put
// back, so where that draft adds the record it changes it rather than adding it again, and a value
// they had set back to what the discard left changes from the one put back.
export function undoneParts<
  Change extends Omit<DiscardChange, "action" | "takesBackOwn"> & {
    action: string;
    takesBackOwn: boolean;
  },
>(changes: readonly Change[]): { submitted: Change[]; own: Change[] } {
  const submitted = changes.filter((change) => !change.takesBackOwn);
  const putBack = new Set(submitted.map(discardRecordKey));
  const valuePutBack = (change: Change) =>
    submitted.find(
      (one) =>
        one.field === change.field &&
        discardRecordKey(one) === discardRecordKey(change),
    ) ?? change;
  return {
    submitted,
    own: changes
      .filter((change) => change.takesBackOwn)
      .map((change) => ({
        ...change,
        ...(change.action === "deleted" && putBack.has(discardRecordKey(change))
          ? { action: "changed" }
          : {}),
        ...(same(change.oldValue, change.newValue)
          ? { newValue: valuePutBack(change).oldValue }
          : {}),
      })),
  };
}

// The changes the history shows of discards: a value only a discard's maker held, never submitted,
// only to them, and a field whose submitted value was kept with that value alone.
export function shownInHistory<
  Change extends Pick<DiscardChange, "recordType" | "recordId" | "field"> & {
    changeSetId: string;
    takesBackOwn: boolean;
  },
>(
  changes: readonly Change[],
  readerMade: (changeSetId: string) => boolean,
): Change[] {
  const fieldOf = (change: Change) =>
    JSON.stringify([
      change.changeSetId,
      discardRecordKey(change),
      change.field,
    ]);
  const submitted = new Set(
    changes.filter((change) => !change.takesBackOwn).map(fieldOf),
  );
  return changes.filter(
    (change) =>
      !change.takesBackOwn ||
      (readerMade(change.changeSetId) && !submitted.has(fieldOf(change))),
  );
}
