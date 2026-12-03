// SPDX-License-Identifier: Apache-2.0

// The user's unpublished changes in words: how many, what each does, and what publishing did.

import type { Unpublished, UnpublishedPublished } from "@fathom/shared";
import { count } from "./numbers.ts";
import type { Phrase } from "./phrase.tsx";
import { givenUpSentence } from "./publish-conflicts.ts";

export const couldNotPublish = "Fathom could not publish the changes.";

export const changeCount = (total: number) =>
  total === 1 ? "1 change" : `${count(total)} changes`;

// What publishing did, as its notification says, with the changes it left since the acting role
// may not make them, and those it gave up.
export function publishedWords({
  total,
  left,
  givenUp = [],
}: UnpublishedPublished): string {
  const gaveUp = givenUpSentence(givenUp);
  if (left === 0) {
    return total === 0
      ? `Nothing was published.${gaveUp}`
      : `Published ${changeCount(total)}.${gaveUp}`;
  }
  if (total === 0) {
    return `Nothing was published. ${left === 1 ? "1 change needs" : `${count(left)} changes need`} another role.${gaveUp}`;
  }
  return `Published ${changeCount(total)}. ${left === 1 ? "1 needs" : `${count(left)} need`} another role.${gaveUp}`;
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
