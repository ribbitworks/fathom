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
  given: {
    untold?: Untold | undefined;
    withheld?: ((id: string) => readonly string[]) | undefined;
  },
) => Promise<void>;

// Set only while a discard at once is made, so this module needs nothing the kinds' discards use.
const finding = new AsyncLocalStorage<GiveBackFinder>();

export const findingGiveBack = <Result>(
  finder: GiveBackFinder,
  discard: () => Promise<Result>,
): Promise<Result> => finding.run(finder, discard);

// The fields of each record that a discard gives back to nobody.
export type Withheld = (recordType: DraftKind, id: string) => readonly string[];

const withholding = new AsyncLocalStorage<Withheld>();

// Makes a discard that gives back none of the fields given, by record, such as a fill's, which only
// make sense together, while every other maker's other changes go back as any discard gives them.
export const givingBackAllBut = <Result>(
  withheld: Withheld,
  discard: () => Promise<Result>,
): Promise<Result> => withholding.run(withheld, discard);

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
  const withheld = withholding.getStore();
  await finding.getStore()?.(transaction, actor, recordType, ids, liveOf, {
    untold,
    withheld: withheld && ((id) => withheld(recordType, id)),
  });
}
