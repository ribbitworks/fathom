// SPDX-License-Identifier: Apache-2.0

// The question a user is asked about each clash on publishing their private changes, as their role
// sees it. Part of the data access layer.

import {
  type BlindField,
  type ChangedField,
  type PrivateConflict,
} from "@fathom/shared";
import { type Maker } from "./draft-makers.ts";
import {
  alike,
  choiceOf,
  conflictSeen,
  fieldOf,
  type LiveChange,
  type LiveSince,
  type Seen,
  type Sides,
  sidesOf,
  type Unresolved,
} from "./private-conflicts.ts";
import { type Row } from "./private-versions.ts";

// How the role sees one side of a field: as the history shows it, in a field the history doesn't
// show, or not at all, where it doesn't see the record's kind or the field's class.
export type SideSeen = ChangedField | "unshown" | "unseen";

// How the role sees both sides of a clash, and of each other field of the choice it is about.
export interface ChoiceSeen {
  mine: SideSeen;
  theirs: SideSeen;
  beside?: readonly { mine: SideSeen; theirs: SideSeen }[];
}

// How the role sees a side, from the sides the history shows it.
export const sideSeen = <Side>(
  shown: ReadonlyMap<Side, ChangedField | undefined>,
  side: Side,
): SideSeen => (shown.has(side) ? (shown.get(side) ?? "unshown") : "unseen");

// Who made the latest change made live since a removal began that the role is shown, by the
// history's rules.
export const liveMaker = (
  liveSince: LiveSince | undefined,
  shows: (change: LiveChange) => boolean,
): string | null => liveSince?.changes.filter(shows).at(-1)?.madeBy ?? null;

// Who made the other side of a clash: who last changed the field, or, for a record, who last
// changed it, though for the user's own removal only someone whose change came after it began,
// and, where the record's change is live, who made it live.
export function otherMaker(
  each: Unresolved,
  maker: Maker | undefined,
  began: Date | null | undefined,
  live: string | null,
): string | null | undefined {
  if ("conflict" in each) {
    // A conflict always has a side someone else changed.
    const changed = sidesOf(each.conflict).find(
      ({ was, theirs }) => !alike(was, theirs),
    ) as Sides;
    return maker?.fieldEditors.get(changed.field);
  }
  if (each.clash.state === "live") return live;
  const later =
    each.clash.removedBy === "theirs" ||
    (maker !== undefined && began instanceof Date && maker.madeAt > began);
  return later ? maker?.madeBy : null;
}

// Where the role doesn't see a side, by the record's kind or the field's class, the clash is given
// up, so nobody overwrites what they can't see. For a whole record, both sides are the record.
export const isBlind = ({
  mine,
  theirs,
}: {
  mine: SideSeen;
  theirs: SideSeen;
}): boolean => mine === "unseen" || theirs === "unseen";

// The clashes found as the role sees them, with those it is blind to, and the fields of each change
// that only someone else changed and the role doesn't see, as conflictSeen sets out.
export function clashesSeen(
  found: readonly Unresolved[],
  isUnseen: (each: Unresolved, side: Sides) => boolean,
  seenOf: (row: Row) => Seen,
): {
  clashes: Unresolved[];
  blindTo: ReadonlySet<Unresolved>;
  following: (row: Row) => readonly string[];
} {
  const blindTo = new Set<Unresolved>();
  const followed = new Map<Row, string[]>();
  const clashes = found.flatMap((each): Unresolved[] => {
    if (!("conflict" in each)) return [each];
    const unseen = choiceOf(each.conflict)
      .filter((side) => isUnseen(each, side))
      .map(({ field }) => field);
    const { asked, following, blind } = conflictSeen(
      each.conflict,
      new Set(unseen),
      seenOf(each.row).published,
    );
    followed.set(each.row, [...(followed.get(each.row) ?? []), ...following]);
    if (asked === undefined) return [];
    const clash = { ...each, conflict: asked };
    if (blind) blindTo.add(clash);
    return [clash];
  });
  return { clashes, blindTo, following: (row) => followed.get(row) ?? [] };
}

// A clash given up as the answer names it: the record, and the field, if any, alone.
export const blindField = (each: Unresolved, subject: string): BlindField => {
  const field = fieldOf(each);
  return {
    recordType: each.kind,
    recordId: each.row.recordId,
    subject,
    ...(field === undefined ? {} : { field }),
  };
};

// A clash the role sees, as it is asked about: a field with both sides where the history shows them
// both, and who made the other value only then, while it is in the published draft; or a whole
// record, with who changed it.
export function askedAbout(
  each: Unresolved,
  subject: string,
  { mine, theirs, beside = [] }: ChoiceSeen,
  by: string | null | undefined,
  token: string,
): PrivateConflict {
  const record = {
    recordType: each.kind,
    recordId: each.row.recordId,
    subject,
  };
  if ("clash" in each) {
    const { removedBy, state } = each.clash;
    return { ...record, removedBy, state, by: by ?? null, token };
  }
  const { field, state } = each.conflict;
  const shown = typeof mine !== "string" && typeof theirs !== "string";
  const rest = beside.flatMap((one) =>
    typeof one.mine !== "string" && typeof one.theirs !== "string"
      ? [{ mine: one.mine, theirs: one.theirs }]
      : [],
  );
  return {
    ...record,
    field,
    ...(shown
      ? { mine, theirs, ...(rest.length === 0 ? {} : { beside: rest }) }
      : {}),
    state,
    by: shown && state !== "live" ? (by ?? null) : null,
    token,
  };
}
