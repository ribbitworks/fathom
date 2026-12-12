// SPDX-License-Identifier: Apache-2.0

// The user's private changes in words: how many, what each does, and what submitting did.

import {
  allOf,
  capitalized,
  type Unpublished,
  type UnpublishedPublished,
  withNeeded,
} from "@fathom/shared";
import { heldAmong } from "./unpublished-links.ts";
import type { Holders } from "./unpublished-links.ts";
import { count } from "./numbers.ts";
import type { Phrase } from "./phrase.tsx";
import { givenUpSentence } from "./publish-conflicts.ts";

export const couldNotPublish = "Fathom could not submit the changes.";

export const changeCount = (total: number) =>
  total === 1 ? "1 change" : `${count(total)} changes`;

// What submitting did, as its notification says, with the changes it left since the acting role
// may not make them, those another account's waiting draft holds, and those it gave up. After
// nothing submitted, each count names its changes; after some, the number alone.
export function publishedWords({
  total,
  left,
  waiting = 0,
  givenUp = [],
}: UnpublishedPublished): string {
  const counted = (n: number) => (total === 0 ? changeCount(n) : count(n));
  const done =
    total === 0 ? "Nothing was submitted." : `Submitted ${changeCount(total)}.`;
  const needs =
    left === 0
      ? ""
      : ` ${counted(left)} ${left === 1 ? "needs" : "need"} another role.`;
  const waits =
    waiting === 0
      ? ""
      : ` ${counted(waiting)} ${waiting === 1 ? "waits" : "wait"} for another draft.`;
  return `${done}${needs}${waits}${givenUpSentence(givenUp)}`;
}

// Whose waiting drafts hold changes, as a phrase, and whether it names more than one.
function holdersPhrase({ names, unnamed }: Holders): {
  phrase: string;
  several: boolean;
} {
  const [only] = names;
  if (names.length === 0) return { phrase: "another draft", several: false };
  if (only !== undefined && names.length === 1 && !unnamed) {
    return { phrase: `${only}'s draft`, several: false };
  }
  return {
    phrase: `drafts by ${allOf(unnamed ? [...names, "someone else"] : names)}`,
    several: true,
  };
}

// Why Submit is turned off for changes another's waiting draft holds.
export function heldReason(holders: Holders): string {
  const { phrase, several } = holdersPhrase(holders);
  return `${capitalized(phrase)} ${several ? "are" : "is"} waiting.`;
}

// How many of the changes Submit leaves private, for whose drafts.
export const waitsLine = (total: number, holders: Holders): string =>
  `${count(total)} ${total === 1 ? "waits" : "wait"} for ${holdersPhrase(holders).phrase}.`;

// What a Submit control says of the changes it counts, given all those it sends: how many go, and
// why the rest wait for another's draft, as a reason that turns it off where none goes, or else a
// note under it.
export function heldSubmit(
  changes: Unpublished["changes"],
  going: readonly string[],
  counted: readonly string[] = going,
): { goes: number; reason?: string; note?: string } {
  const { keys, holders } = heldAmong(changes, going);
  const waits = counted.filter((key) => keys.has(key)).length;
  const goes = counted.length - waits;
  if (waits === 0) return { goes };
  return goes === 0
    ? { goes, reason: heldReason(holders) }
    : { goes, note: waitsLine(waits, holders) };
}

// Why each of the user's changes waits for another's draft, with when the first draft holding it
// was submitted: those such a draft holds, and those that use them.
export function heldReasons(
  changes: Unpublished["changes"],
): Map<string, { reason: string; submittedAt: string }> {
  const links = new Map(changes.map(({ key, linked }) => [key, linked]));
  const byKey = new Map(changes.map((change) => [change.key, change]));
  return new Map(
    changes.flatMap(({ key }) => {
      const needed = [...withNeeded(links, [key])];
      const { keys, holders } = heldAmong(changes, needed);
      const first = needed
        .map((one) => byKey.get(one)?.heldBy)
        .find((held) => held !== undefined);
      return keys.has(key) && first !== undefined
        ? [
            [
              key,
              { reason: heldReason(holders), submittedAt: first.submittedAt },
            ],
          ]
        : [];
    }),
  );
}

const verbs = new Map([
  ["created", "Added"],
  ["changed", "Changed"],
  ["deleted", "Removed"],
]);

const newOrder = "the new order for ";

// A change in words, as a record's menu puts its draft: what was done, in semibold, then to what. A
// change without an action is a new order.
export function changeWords({
  subject,
  action,
  discarded,
}: Unpublished["changes"][number]): Phrase {
  const order = subject.startsWith(newOrder);
  if (discarded === true) {
    return [
      { strong: "Discarded" },
      order ? ` ${subject}` : ` the draft of ${subject}`,
    ];
  }
  const verb = action === undefined ? undefined : verbs.get(action);
  if (verb !== undefined) return [{ strong: verb }, ` ${subject}`];
  return [{ strong: "Reordered" }, ` ${subject.slice(newOrder.length)}`];
}
