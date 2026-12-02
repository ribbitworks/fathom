// SPDX-License-Identifier: Apache-2.0

// The rules of the question publishing asks when someone else changed some of the changes since:
// what each side of a clash is called, who changed them, which side is kept, and why Publish waits.

import {
  allOf,
  type BlindField,
  capitalized,
  draftKey,
  type PrivateConflict,
  type Resolution,
  type Unpublished,
} from "@fathom/shared";
import { fieldName, valueText } from "./changes.ts";
import { count } from "./numbers.ts";

export type Side = "mine" | "theirs";

// Which side is kept of each clash chosen so far, by clashKey.
export type Kept = ReadonlyMap<string, Side>;

// A clash's place among the others: its record, and its field, if any.
export const clashKey = ({
  recordType,
  recordId,
  field,
}: Pick<PrivateConflict, "recordType" | "recordId" | "field">): string =>
  JSON.stringify([recordType, recordId, field ?? null]);

// The sides kept that still stand when the server asks again: those of clashes whose other side is
// as it was shown, since one changed again is chosen again.
export function keptAgain(
  kept: Kept,
  shown: readonly PrivateConflict[],
  asked: readonly PrivateConflict[],
): Map<string, Side> {
  const tokens = new Map(shown.map((clash) => [clashKey(clash), clash.token]));
  return new Map(
    asked.flatMap((clash): [string, Side][] => {
      const key = clashKey(clash);
      const side = kept.get(key);
      return side !== undefined && tokens.get(key) === clash.token
        ? [[key, side]]
        : [];
    }),
  );
}

// What publishing sends for the sides kept.
export const resolutionsOf = (
  clashes: readonly PrivateConflict[],
  kept: Kept,
): Resolution[] =>
  clashes.flatMap((clash) => {
    const keep = kept.get(clashKey(clash));
    return keep === undefined
      ? []
      : [
          {
            recordType: clash.recordType,
            recordId: clash.recordId,
            ...(clash.field === undefined ? {} : { field: clash.field }),
            keep,
            token: clash.token,
          },
        ];
  });

// The name of the value a clash is about, such as Site, as the change history names it, or none for
// a value the history doesn't show or a clash on a whole record.
export function clashName(clash: PrivateConflict): string | undefined {
  const change = clash.mine ?? clash.theirs;
  return clash.field === undefined || change === undefined
    ? undefined
    : fieldName(change, clash.recordType);
}

// What the value was before either side changed it, in words, where it is shown and had one.
export function clashWas(clash: PrivateConflict): string | undefined {
  const change = clash.mine ?? clash.theirs;
  if (clash.field === undefined || change === undefined) return undefined;
  return valueText(change.field, change.oldValue) ?? undefined;
}

// What one side of a clash makes the value or the record, in words: the value it gives, None where
// it empties it, Changed where its values aren't shown, and Removed or Changed for a whole record.
export function sideValue(clash: PrivateConflict, side: Side): string {
  if (clash.field === undefined) {
    return clash.removedBy === side ? "Removed" : "Changed";
  }
  const change = side === "mine" ? clash.mine : clash.theirs;
  if (change === undefined) return "Changed";
  return valueText(change.field, change.newValue) ?? "None";
}

// What one side of a clash does to its record, for its mark: removes it, or changes it.
export const sideAction = (
  clash: PrivateConflict,
  side: Side,
): "changed" | "deleted" =>
  clash.field === undefined && clash.removedBy === side ? "deleted" : "changed";

const stateWords: Record<PrivateConflict["state"], string> = {
  waiting: "waiting",
  rejected: "rejected",
  live: "live",
};

// Whose a side is: the user's own, unpublished, or the other change's maker, where known, and
// where it is, such as Ana Brandt, waiting.
export function sideWhose(clash: PrivateConflict, side: Side): string {
  if (side === "mine") return "Unpublished";
  const state = stateWords[clash.state];
  return clash.by === null ? capitalized(state) : `${clash.by}, ${state}`;
}

// Who changed the clashing values since, and how many, such as "Ana Brandt changed 1 of these
// values since." A change whose maker the role doesn't know is someone else's.
export function changedSince(clashes: readonly PrivateConflict[]): string {
  const known = [
    ...new Set(clashes.flatMap(({ by }) => (by === null ? [] : [by]))),
  ];
  const who = allOf([
    ...known,
    ...(clashes.some(({ by }) => by === null) ? ["someone else"] : []),
  ]);
  const values = clashes.every(({ field }) => field !== undefined);
  return `${capitalized(who)} changed ${count(clashes.length)} of these ${values ? "values " : ""}since.`;
}

// A value given up, or a whole record's change, since someone else changed it and the role in use
// can't see it; the rest of the record's change still goes.
export const givenUpLine = ({ subject, field }: BlindField): string =>
  field === undefined
    ? `${subject}: the change was given up, since someone else changed it and this role can't see it.`
    : `${subject}: a value was given up, since someone else changed it and this role can't see it.`;

// Each line of what was given up, once, in the order given.
export const givenUpLines = (givenUp: readonly BlindField[]): string[] => [
  ...new Set(givenUp.map(givenUpLine)),
];

// How many values were given up, as publishing's notification adds it, or nothing for none.
export function givenUpSentence(givenUp: readonly BlindField[]): string {
  if (givenUp.length === 0) return "";
  return givenUp.length === 1
    ? " 1 value was given up, since someone else changed it and this role can't see it."
    : ` ${count(givenUp.length)} values were given up, since someone else changed them and this role can't see them.`;
}

// Why Publish waits, or nothing once a side is kept of every clash: the one value still to choose,
// such as "Choose which Site to keep first", or every clash still to choose.
export function stillToChoose(
  clashes: readonly PrivateConflict[],
  kept: Kept,
): string | undefined {
  const open = clashes.filter((clash) => !kept.has(clashKey(clash)));
  const [only] = open;
  if (only === undefined) return undefined;
  const name = clashName(only);
  return open.length === 1 && name !== undefined
    ? `Choose which ${name} to keep first`
    : "Choose which to keep first";
}

// The changes publishing takes along beside the clashes, which go through without asking.
export const alsoPublished = (
  going: Unpublished["changes"],
  clashes: readonly PrivateConflict[],
): Unpublished["changes"] => {
  const asked = new Set(
    clashes.map(({ recordType, recordId }) => draftKey(recordType, recordId)),
  );
  return going.filter(({ key }) => !asked.has(key));
};
