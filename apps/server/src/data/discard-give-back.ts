// SPDX-License-Identifier: Apache-2.0

// Where each kind's discard of a published draft hands the other makers' parts of it to be given
// back, while a discard at once is made. Part of the data access layer.

import { AsyncLocalStorage } from "node:async_hooks";
import { type DraftKind } from "@fathom/shared";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";

// What a discard by someone who isn't told of all a draft holds does with the rest: the fields it
// leaves waiting, if any. Every other maker's part goes back whether or not any stay, even where the
// discarder made no part of the draft, so nothing that follows tells them that some did.
export interface Untold {
  staying: readonly string[];
}

// Finds the other makers' parts of the published drafts of the records of one kind given, to give
// back once the discard is submitted.
export type GiveBackFinder = (
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  liveOf: (id: string) => Recorded | undefined,
  untold?: Untold,
) => Promise<void>;

// Set only while a discard at once is made, so this module needs nothing the kinds' discards use.
const finding = new AsyncLocalStorage<GiveBackFinder>();

export const findingGiveBack = <Result>(
  finder: GiveBackFinder,
  discard: () => Promise<Result>,
): Promise<Result> => finding.run(finder, discard);

// Makes a discard that gives nothing back, even within a discard at once.
export const givingNothingBack = <Result>(
  discard: () => Promise<Result>,
): Promise<Result> => finding.exit(discard);

// Within a discard at once, hands over the other makers' parts of the published drafts of the
// records of one kind given. Called before the discard changes anything, so it reads the drafts as
// everyone saw them. Outside one, does nothing.
export async function othersGivenBackIn(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  liveOf: (id: string) => Recorded | undefined,
  untold?: Untold,
): Promise<void> {
  await finding.getStore()?.(
    transaction,
    actor,
    recordType,
    ids,
    liveOf,
    untold,
  );
}
