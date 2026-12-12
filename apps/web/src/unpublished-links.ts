// SPDX-License-Identifier: Apache-2.0

// Which of the user's unpublished changes are chosen, and which go with them, as the server links
// them.

import {
  type DraftsAsked,
  draftKeysOf,
  type Unpublished,
  withNeeded,
  withUsers,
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

// Whose waiting drafts hold changes: the names the user is told, and whether any names nobody.
export interface Holders {
  names: string[];
  unnamed: boolean;
}

// Those of the changes going that Submit leaves private, as the server does: those another
// account's waiting draft holds, and those that use them, the whole way along, with whose drafts
// hold them.
export function heldAmong(
  changes: Unpublished["changes"],
  going: readonly string[],
): { keys: ReadonlySet<string>; holders: Holders } {
  const goes = new Set(going);
  const held = changes.flatMap(({ key, heldBy }) =>
    heldBy !== undefined && goes.has(key) ? [{ key, heldBy }] : [],
  );
  const staying = withUsers(
    new Map(changes.map(({ key, linked }) => [key, linked])),
    held.map(({ key }) => key),
  );
  return {
    keys: new Set(
      changes
        .map(({ key }) => key)
        .filter((key) => staying.has(key) && goes.has(key)),
    ),
    holders: {
      names: [...new Set(held.flatMap(({ heldBy }) => heldBy.names))],
      unnamed: held.some(({ heldBy }) => heldBy.names.length === 0),
    },
  };
}
