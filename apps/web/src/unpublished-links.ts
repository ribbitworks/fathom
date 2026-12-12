// SPDX-License-Identifier: Apache-2.0

// Which of the user's unpublished changes are chosen, which go with them, as the server links them,
// and which Submit leaves private while another account's waiting draft holds them.

import {
  type DraftsAsked,
  draftKeysOf,
  publishableAmong,
  type Unpublished,
  withNeeded,
} from "@fathom/shared";

// The user's other changes that publishing those asked for publishes with them, as the server adds
// them: every change they use, or were saved with, the whole way along, in the order listed.
export function publishedAlong(
  changes: Unpublished["changes"],
  asked: DraftsAsked,
): Unpublished["changes"] {
  const chosen = new Set(draftKeysOf(asked));
  const going = withNeeded(
    new Map(changes.map(({ key, linked }) => [key, linked])),
    [...chosen],
  );
  return changes.filter(({ key }) => going.has(key) && !chosen.has(key));
}

// The user's changes asked for, in the order listed.
export function askedAmong(
  changes: Unpublished["changes"],
  asked: DraftsAsked,
): Unpublished["changes"] {
  const chosen = new Set(draftKeysOf(asked));
  return changes.filter(({ key }) => chosen.has(key));
}

// Whose waiting drafts hold changes: the names the user is told, and how many name nobody.
export interface Holders {
  names: string[];
  unnamed: number;
}

// The keys of the changes publishing those asked for sends, as the server adds those that go with
// them, or of every change when none is asked for.
export function goingKeys(
  changes: Unpublished["changes"],
  asked?: DraftsAsked,
): string[] {
  return (
    asked === undefined
      ? changes
      : [...askedAmong(changes, asked), ...publishedAlong(changes, asked)]
  ).map(({ key }) => key);
}

const linksOf = (changes: Unpublished["changes"]) =>
  new Map(changes.map(({ key, linked }) => [key, linked]));

const holdersOf = (
  held: readonly { heldBy: { names: readonly string[] } }[],
): Holders => ({
  names: [...new Set(held.flatMap(({ heldBy }) => heldBy.names))],
  unnamed: held.filter(({ heldBy }) => heldBy.names.length === 0).length,
});

const heldIn = (changes: Unpublished["changes"], keys: ReadonlySet<string>) =>
  changes.flatMap(({ key, heldBy }) =>
    heldBy !== undefined && keys.has(key) ? [{ key, heldBy }] : [],
  );

// Those of the changes going that Submit leaves private, as the server does: those another
// account's waiting draft holds, and those that use them, the whole way along, with whose drafts
// hold them.
export function heldAmong(
  changes: Unpublished["changes"],
  going: readonly string[],
): { keys: ReadonlySet<string>; holders: Holders } {
  const held = heldIn(changes, new Set(going));
  const goes = publishableAmong(
    linksOf(changes),
    going,
    held.map(({ key }) => key),
  );
  return {
    keys: new Set(going.filter((key) => !goes.has(key))),
    holders: holdersOf(held),
  };
}

// Each change Submit leaves private, by key, with whose drafts hold it or a change it uses, and when
// the first of those was submitted, its own before one it uses.
export function heldByKey(
  changes: Unpublished["changes"],
): Map<string, { holders: Holders; submittedAt: string }> {
  const links = linksOf(changes);
  return new Map(
    [...links.keys()].flatMap((key) => {
      const holding = heldIn(changes, withNeeded(links, [key]));
      const [first] = [...holding.filter((one) => one.key === key), ...holding];
      return first === undefined
        ? []
        : [
            [
              key,
              {
                holders: holdersOf(holding),
                submittedAt: first.heldBy.submittedAt,
              },
            ],
          ];
    }),
  );
}
