// SPDX-License-Identifier: Apache-2.0

// Which of a user's private changes they took back before submitting, so nobody else ever sees them,
// from facts the history read gives. Pure.

import { type Change, stableJson, type StoredChange } from "./changes.ts";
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
  // Whether it is to the record's draft; one saved live with it stands whatever became of the draft.
  draft: boolean;
  // Whether the user's private change to the record holds it, having begun no later than it.
  held: boolean;
  // Whether a change given up names it.
  givenUp: boolean;
  // Whether it discards the record's submitted draft, and with it every private change before it.
  discards: boolean;
  // Whether it records something of the record other than a value of its draft, so it stands with it.
  noValue: boolean;
}

// What submitting does to a field, from the value everyone else sees to the one submitted.
export type Effect = Pick<
  StoredChange,
  "oldValue" | "newValue" | "tier" | "peopleDays"
>;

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

// What stands of the changes to one field, given what submitting does to it. Someone else may have
// changed the field meanwhile, so a user back where they started may still change it for everyone,
// and one who took theirs value for value may not. A change given back is recorded after those made
// over it, so the last made isn't always the one submitted.
function standingInField(
  made: readonly SubmittedChange[],
  effect: Effect | undefined,
): Standing {
  if (effect === undefined) return { asMade: [], restated: [] };
  const submitted = stableJson(effect.newValue);
  const submits = ({ newValue }: SubmittedChange) =>
    stableJson(newValue) === submitted;
  const standing = standingAsMade(made);
  if (standing.slice(-1).some(submits)) {
    return { asMade: standing, restated: [] };
  }
  // The last that gave the value submitted, or else the last.
  const last = made.slice(made.findLastIndex(submits)).slice(0, 1);
  return { asMade: [], restated: last.map(({ id }) => [id, effect]) };
}

// A record's changes since its submitted draft was last discarded, if it was.
interface RecordChanges<Submitted> {
  going: Submitted;
  discarded: boolean;
  made: SubmittedChange[];
}

// What stands of the changes to one record. Removing it leaves only its removal, as no value it held
// is submitted. After a discard of the submitted draft, what stands is what was made since, as
// submitting it changes the record from the discard on, not from the draft discarded.
function standingInRecord<Submitted>(
  { going, discarded, made }: RecordChanges<Submitted>,
  effectOn: (submitted: Submitted, field: string) => Effect | undefined,
): Standing[] {
  const kept = made.filter(({ givenUp }) => !givenUp);
  const removal = kept.slice(
    kept.findLastIndex(({ action }) => action !== "deleted") + 1,
  );
  if (removal.length > 0) return [{ asMade: removal, restated: [] }];
  const byField = new Map<string, SubmittedChange[]>();
  for (const change of made) {
    const ofField = byField.get(change.field) ?? [];
    ofField.push(change);
    byField.set(change.field, ofField);
  }
  return [...byField].map(([field, ofField]) =>
    discarded || ofField.every(({ noValue }) => noValue)
      ? { asMade: standingAsMade(ofField), restated: [] }
      : standingInField(ofField, effectOn(going, field)),
  );
}

// What submitting leaves private, by change, and what it records again as the effect given.
export interface TakenBack {
  taken: ReadonlySet<number>;
  restated: ReadonlyMap<number, Effect>;
}

// What the user took back of the changes given, in the order made, where submitted holds what is
// submitted now, by record, and effectOn says what that does to a field for everyone, if anything. A
// value replaced by another before submitting isn't taken back.
export function takenBackAmong<Submitted extends object>(
  made: readonly SubmittedChange[],
  submitted: ReadonlyMap<string, Submitted>,
  effectOn: (submitted: Submitted, field: string) => Effect | undefined,
): TakenBack {
  const taken = new Set(made.filter(({ draft }) => draft).map(({ id }) => id));
  const records = new Map<string, RecordChanges<Submitted>>();
  for (const change of made) {
    const record = changeKey(change);
    const going = submitted.get(record);
    if (!change.draft || !change.held || !going) continue;
    if (change.discards && !change.givenUp) {
      taken.delete(change.id);
      records.set(record, { going, discarded: true, made: [] });
      continue;
    }
    const ofRecord = records.get(record) ?? {
      going,
      discarded: false,
      made: [],
    };
    ofRecord.made.push(change);
    records.set(record, ofRecord);
  }
  const standing = [...records.values()].flatMap((ofRecord) =>
    standingInRecord(ofRecord, effectOn),
  );
  const restated = new Map(standing.flatMap((each) => each.restated));
  for (const { id } of standing.flatMap(({ asMade }) => asMade)) {
    taken.delete(id);
  }
  for (const id of restated.keys()) taken.delete(id);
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
