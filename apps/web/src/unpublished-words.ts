// SPDX-License-Identifier: Apache-2.0

// The user's private changes in words: how many, what each does, and what submitting did.

import type { Unpublished, UnpublishedPublished } from "@fathom/shared";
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
      : ` ${counted(waiting)} ${waiting === 1 ? "waits" : "wait"} for another's draft.`;
  return `${done}${needs}${waits}${givenUpSentence(givenUp)}`;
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
