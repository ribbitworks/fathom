// SPDX-License-Identifier: Apache-2.0

// Which of a user's private changes they took back before submitting, so nobody else ever sees them,
// from facts the history read gives. Pure.

import {
  type Change,
  sameValue,
  stableJson,
  type StoredChange,
} from "./changes.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change in a change set whose records are being submitted.
export interface SubmittedChange {
  id: number;
  changeSetId: string;
  // The change set its own undid, if any.
  undoes: string | null;
  recordType: string;
  recordId: string;
  action: Change["action"];
  field: string;
  oldValue: unknown;
  newValue: unknown;
  tier: string;
  // Whether it is to the record's draft; one saved live with it stands whatever became of the draft.
  draft: boolean;
  // Whether the user's private change to the record holds it, having begun no later than it.
  held: boolean;
  // Whether a change given up names it.
  givenUp: boolean;
  // Whether it discards the record's submitted draft, and with it every private change before it.
  discards: boolean;
  // Whether, in a discard, it took back the user's own private change, not the submitted draft.
  takesBackOwn: boolean;
  // Whether it records something of the record other than a value of its draft, so it stands with it.
  noValue: boolean;
  // The people and days a change to a feature team's members or lead gives, told only to those who
  // see them.
  peopleDays?: StoredChange["peopleDays"];
}

// What submitting does to a field, from the value everyone else sees to the one submitted.
export type Effect = Pick<
  StoredChange,
  "oldValue" | "newValue" | "tier" | "peopleDays"
>;

// What submitting a record does: whether it removes it, and what it does to each field it changes.
export interface Submission {
  removes: boolean;
  effects: ReadonlyMap<string, Effect>;
}

// What stands of a record or field: the changes as made, and those to record again as the effect
// given, since as made they would show others a value taken back.
interface Standing {
  asMade: readonly SubmittedChange[];
  restated: readonly (readonly [id: number, effect: Effect])[];
}

// The changes to one field left once each private change set undone, and its undo, are dropped. Read
// newest first, so an undo itself undone leaves what it undid standing.
function withoutUndone(made: readonly SubmittedChange[]): SubmittedChange[] {
  const own = new Set(made.map(({ changeSetId }) => changeSetId));
  const undone = new Set<string>();
  for (const { changeSetId, undoes } of [...made].reverse()) {
    if (undoes !== null && own.has(undoes) && !undone.has(changeSetId)) {
      undone.add(undoes);
    }
  }
  return made.filter(
    ({ changeSetId, undoes }) =>
      !undone.has(changeSetId) && (undoes === null || !undone.has(undoes)),
  );
}

// The changes to one field left once each run that brings it back to a value it had is dropped.
function withoutReturns(made: readonly SubmittedChange[]): SubmittedChange[] {
  const standing: { change: SubmittedChange; from: string }[] = [];
  const places = new Map<string, number>();
  const backTo = (value: string) => {
    const place = places.get(value);
    if (place === undefined) return false;
    for (const { from } of standing.splice(place)) places.delete(from);
    return true;
  };
  for (const change of made) {
    // A discard also records a value its maker had already set back, which changes nothing.
    if (sameValue(change.oldValue, change.newValue)) continue;
    if (backTo(stableJson(change.newValue))) continue;
    const from = stableJson(change.oldValue);
    backTo(from);
    places.set(from, standing.length);
    standing.push({ change, from });
  }
  return standing.map(({ change }) => change);
}

// The changes to one field that stand, as made, whatever anyone else did meanwhile.
const standingAsMade = (made: readonly SubmittedChange[]): SubmittedChange[] =>
  withoutReturns(withoutUndone(made).filter(({ givenUp }) => !givenUp));

// Whether the changes that stand may be shown as made: each starts where the one before ended, the
// first from no value only the user's private changes gave, and they end at the value submitted. A
// value submitting merged with what the user doesn't see matches no change, so any end will do.
function showsAsMade(
  standing: readonly SubmittedChange[],
  made: readonly SubmittedChange[],
  { oldValue, newValue }: Effect,
): boolean {
  const gave = (value: unknown, changes: readonly SubmittedChange[]) =>
    changes.some((change) => sameValue(change.newValue, value));
  const [first, ...others] = standing;
  return (
    first !== undefined &&
    (sameValue(first.oldValue, oldValue) || !gave(first.oldValue, made)) &&
    others.every((change, place) =>
      gave(change.oldValue, standing.slice(place, place + 1)),
    ) &&
    (gave(newValue, standing.slice(-1)) || !gave(newValue, made))
  );
}

// The days a run of changes to a field gives, as one change: those it started from and who led until
// then, from its first, and those it ends with, from its last, so nobody is told a lead the run
// passed through.
function runDays(
  first: SubmittedChange,
  last: SubmittedChange,
): Effect["peopleDays"] {
  const days = {
    old: first.peopleDays?.old ?? {},
    new: last.peopleDays?.new ?? {},
  };
  const leadUntil = first.peopleDays?.leadUntil;
  if (
    leadUntil === undefined &&
    Object.values(days).every((given) => Object.keys(given).length === 0)
  )
    return null;
  return { ...days, ...(leadUntil === undefined ? {} : { leadUntil }) };
}

// A run of a maker's changes to a field as one change, from where its first started to where its last
// ended, recorded on its first where the run adds the record, so undoing it takes the record away
// again, and on its last otherwise.
function runAsOne(
  first: SubmittedChange,
  last: SubmittedChange,
): readonly [id: number, effect: Effect] {
  return [
    first.action === "created" ? first.id : last.id,
    {
      oldValue: first.oldValue,
      newValue: last.newValue,
      tier: last.tier,
      peopleDays: runDays(first, last),
    },
  ];
}

// What stands of the changes to one field, given what submitting does to it. Someone else may have
// changed the field meanwhile, so a user back where they started may still change it for everyone,
// and one who took theirs value for value may not. A change given back is recorded after those made
// over it, so the last made isn't always the one submitted. A run of changes stands as one, so a value
// replaced before submitting is never shown to others; its ends are the maker's own values, so it
// shows nothing a merge with what they don't see brought.
function standingInField(
  made: readonly SubmittedChange[],
  effect: Effect | undefined,
): Standing {
  if (effect === undefined) return { asMade: [], restated: [] };
  const standing = standingAsMade(made);
  if (showsAsMade(standing, made, effect)) {
    const [first, ...others] = standing;
    const last = others.at(-1);
    return first === undefined || last === undefined
      ? { asMade: standing, restated: [] }
      : { asMade: [], restated: [runAsOne(first, last)] };
  }
  // The last that gave the value submitted, or else the last.
  const last = made
    .slice(
      made.findLastIndex(({ newValue }) =>
        sameValue(newValue, effect.newValue),
      ),
    )
    .slice(0, 1);
  return { asMade: [], restated: last.map(({ id }) => [id, effect]) };
}

// A record's changes since its submitted draft was last discarded, if it was, with that discard's
// changes to the draft, by field.
interface RecordChanges {
  submission: Submission;
  discarded: Map<string, SubmittedChange>;
  made: SubmittedChange[];
}

// What submitting does to a field from a discard of the submitted draft on, which others see first.
function effectSince(
  discard: SubmittedChange | undefined,
  effect: Effect | undefined,
): Effect | undefined {
  if (discard === undefined) return effect;
  const since = {
    oldValue: discard.newValue,
    newValue: effect === undefined ? discard.oldValue : effect.newValue,
    tier: effect?.tier ?? discard.tier,
    peopleDays: effect?.peopleDays ?? null,
  };
  return sameValue(since.oldValue, since.newValue) ? undefined : since;
}

// What stands of the changes to one record. Removing it leaves only its last removal, as no value it
// held is submitted.
function standingInRecord({
  submission,
  discarded,
  made,
}: RecordChanges): Standing[] {
  if (submission.removes) {
    const removals = made.filter(
      ({ action, givenUp }) => action === "deleted" && !givenUp,
    );
    const last = removals.at(-1)?.changeSetId;
    return [
      {
        asMade: removals.filter(({ changeSetId }) => changeSetId === last),
        restated: [],
      },
    ];
  }
  const byField = new Map<string, SubmittedChange[]>();
  for (const change of made) {
    const ofField = byField.get(change.field) ?? [];
    ofField.push(change);
    byField.set(change.field, ofField);
  }
  return [...byField].map(([field, ofField]) =>
    ofField.every(({ noValue }) => noValue)
      ? { asMade: standingAsMade(ofField), restated: [] }
      : standingInField(
          ofField,
          effectSince(discarded.get(field), submission.effects.get(field)),
        ),
  );
}

// What submitting leaves private, by change, and what it records again as the effect given.
export interface TakenBack {
  taken: ReadonlySet<number>;
  restated: ReadonlyMap<number, Effect>;
}

// What the user took back of the changes given, in the order made, where submissions says what
// submitting each record submitted now does. A value replaced by another before submitting is taken
// back, the change that replaced it recorded again from the value before.
export function takenBackAmong(
  made: readonly SubmittedChange[],
  submissions: ReadonlyMap<string, Submission>,
): TakenBack {
  const taken = new Set(made.filter(({ draft }) => draft).map(({ id }) => id));
  const records = new Map<string, RecordChanges>();
  for (const change of made) {
    const record = changeKey(change);
    const submission = submissions.get(record);
    if (!change.draft || !change.held || !submission) continue;
    const ofRecord = records.get(record) ?? {
      submission,
      discarded: new Map<string, SubmittedChange>(),
      made: [],
    };
    records.set(record, ofRecord);
    if (change.discards && !change.givenUp) {
      taken.delete(change.id);
      ofRecord.made = [];
      if (!change.takesBackOwn) ofRecord.discarded.set(change.field, change);
      continue;
    }
    ofRecord.made.push(change);
  }
  const standing = [...records.values()].flatMap(standingInRecord);
  const restated = new Map(standing.flatMap((each) => each.restated));
  for (const { id } of standing.flatMap(({ asMade }) => asMade)) {
    taken.delete(id);
  }
  for (const id of restated.keys()) taken.delete(id);
  // A later lead brought to today is recorded as the same lead, so it goes as the change of its day.
  const setOf = (change: SubmittedChange) =>
    `${change.changeSetId} ${changeKey(change)}`;
  const daysStanding = new Set(
    made
      .filter(({ id, field }) => field === "leadFrom" && !taken.has(id))
      .map(setOf),
  );
  for (const change of made) {
    if (
      change.field === "leadId" &&
      sameValue(change.oldValue, change.newValue) &&
      daysStanding.has(setOf(change))
    ) {
      taken.delete(change.id);
    }
  }
  return { taken, restated };
}

type Saved = Pick<
  StoredChange,
  "id" | "takesBackOwn" | "oldValue" | "newValue" | "tier" | "peopleDays"
>;

// A change set's changes as submitting publishes them, and those it leaves private. A discard keeps
// its maker's own changes it took back, which the history already shows to them alone, so undoing it
// still finds all it took.
export function partsOf<Change extends Saved>(
  saved: readonly Change[],
  { taken, restated }: TakenBack,
): { standing: Change[]; back: Change[]; asMade: boolean } {
  if (saved.every(({ id }) => taken.has(id))) {
    return { standing: [], back: [...saved], asMade: true };
  }
  const isBack = ({ id, takesBackOwn }: Change) =>
    taken.has(id) && !takesBackOwn;
  const back = saved.filter(isBack);
  return {
    standing: saved
      .filter((change) => !isBack(change))
      .map((change) => ({ ...change, ...restated.get(change.id) })),
    back,
    asMade: back.length === 0 && !saved.some(({ id }) => restated.has(id)),
  };
}
