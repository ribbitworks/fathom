// SPDX-License-Identifier: Apache-2.0

// Which of a user's private changes they took back before submitting, so nobody else ever sees them,
// from facts the history read gives. Pure.

import { sameValue, type StoredChange } from "./changes.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change in a change set whose records are being submitted.
export interface SubmittedChange {
  id: number;
  recordType: string;
  recordId: string;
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

// The identifiers of the changes taken back, of those given in the order made, where submitted says
// whether a record is submitted now, and changesField whether that changes the field for everyone.
// A value replaced by another before submitting isn't taken back.
export function takenBackAmong(
  made: readonly SubmittedChange[],
  submitted: (record: string) => boolean,
  changesField: (record: string, field: string) => boolean,
): Set<number> {
  const taken = new Set(made.filter(({ draft }) => draft).map(({ id }) => id));
  const discards: SubmittedChange[] = [];
  const fields = new Map<string, Map<string, SubmittedChange[]>>();
  for (const change of made) {
    const record = changeKey(change);
    if (!change.draft || !change.held || change.givenUp || !submitted(record)) {
      continue;
    }
    if (change.discards) {
      fields.delete(record);
      discards.push(change);
      continue;
    }
    const ofRecord = fields.get(record) ?? new Map<string, SubmittedChange[]>();
    ofRecord.set(change.field, [...(ofRecord.get(change.field) ?? []), change]);
    fields.set(record, ofRecord);
  }
  const standing = [...fields].flatMap(([record, ofRecord]) =>
    [...ofRecord].flatMap(([field, ofField]) =>
      standingInField(ofField, () => changesField(record, field)),
    ),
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
