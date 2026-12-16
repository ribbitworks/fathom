// SPDX-License-Identifier: Apache-2.0

// Which of a user's private changes they took back before submitting, so nobody else ever sees them,
// from facts the history read gives. Pure.

import { type Change, sameValue, type StoredChange } from "./changes.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change in a change set whose records are being submitted.
export interface SubmittedChange {
  id: number;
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
}

// The changes left once each run that brings the field back to a value it had is dropped.
function withoutReturns(
  made: readonly SubmittedChange[],
): readonly SubmittedChange[] {
  let standing: readonly SubmittedChange[] = [];
  for (const change of made) {
    const from = standing.findIndex(({ oldValue }) =>
      sameValue(oldValue, change.newValue),
    );
    standing = from === -1 ? [...standing, change] : standing.slice(0, from);
  }
  return standing;
}

// The changes to one field that stand. Someone else may have changed the field meanwhile, so a user
// back where they started may still change it for everyone, and one who took theirs value for value
// may not.
function standingInField(
  made: readonly SubmittedChange[],
  changesField: () => boolean,
): readonly SubmittedChange[] {
  const standing = withoutReturns(made);
  if (standing.length === 1) return standing;
  if (!changesField()) return [];
  return standing.length === 0 ? made.slice(-1) : standing;
}

// The changes to one record that stand. Removing it leaves only its removal, as no value it held is
// submitted.
function standingInRecord(
  made: readonly SubmittedChange[],
  changesField: (field: string) => boolean,
): readonly SubmittedChange[] {
  const removal = made.slice(
    made.findLastIndex(({ action }) => action !== "deleted") + 1,
  );
  if (removal.length > 0) return removal;
  const byField = new Map<string, SubmittedChange[]>();
  for (const change of made) {
    const ofField = byField.get(change.field) ?? [];
    ofField.push(change);
    byField.set(change.field, ofField);
  }
  return [...byField].flatMap(([field, ofField]) =>
    standingInField(ofField, () => changesField(field)),
  );
}

// The identifiers of the changes taken back, of those given in the order made, where submitted holds
// what is submitted now, by record, and changesField says whether that changes the field for
// everyone. A value replaced by another before submitting isn't taken back.
export function takenBackAmong<Submitted extends object>(
  made: readonly SubmittedChange[],
  submitted: ReadonlyMap<string, Submitted>,
  changesField: (submitted: Submitted, field: string) => boolean,
): Set<number> {
  const taken = new Set(made.filter(({ draft }) => draft).map(({ id }) => id));
  const discards: SubmittedChange[] = [];
  const records = new Map<
    string,
    { going: Submitted; ofRecord: SubmittedChange[] }
  >();
  for (const change of made) {
    const record = changeKey(change);
    const going = submitted.get(record);
    if (!change.draft || !change.held || change.givenUp || !going) continue;
    if (change.discards) {
      records.delete(record);
      discards.push(change);
      continue;
    }
    const ofRecord: SubmittedChange[] = records.get(record)?.ofRecord ?? [];
    ofRecord.push(change);
    records.set(record, { going, ofRecord });
  }
  const standing = [...records.values()].flatMap(({ going, ofRecord }) =>
    standingInRecord(ofRecord, (field) => changesField(going, field)),
  );
  for (const { id } of [...discards, ...standing]) taken.delete(id);
  return taken;
}

// A change set's changes as submitting publishes them, and those it leaves private, given those
// taken back. A discard keeps its maker's own changes it took back, which the history already shows
// to them alone, so undoing it still finds all it took.
export function partsOf<
  Change extends Pick<StoredChange, "id" | "takesBackOwn">,
>(
  saved: readonly Change[],
  taken: ReadonlySet<number>,
): { standing: Change[]; back: Change[] } {
  if (saved.every(({ id }) => taken.has(id))) {
    return { standing: [], back: [...saved] };
  }
  const isBack = ({ id, takesBackOwn }: Change) =>
    taken.has(id) && !takesBackOwn;
  return {
    standing: saved.filter((change) => !isBack(change)),
    back: saved.filter(isBack),
  };
}
