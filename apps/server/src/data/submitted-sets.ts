// SPDX-License-Identifier: Apache-2.0

// Which of a user's private change sets submitting publishes: those whose changes are submitted,
// parted from any they took back, which stay in their own history alone. Part of the data access
// layer.

import { changes, changeSets } from "@fathom/db";
import { endsDraft } from "@fathom/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { type Actor } from "../access.ts";
import { makerKinds } from "./change-set-kinds.ts";
import { type StoredChange, type Transaction } from "./changes.ts";
import { openChangeSets, stillHeld, stillToSubmit } from "./draft-makers.ts";
import { madeInOrder, wasGivenUp } from "./history-order.ts";
import { recordsMadeWith } from "./lists-made-with.ts";
import { copyPart, type PartedSet } from "./private-set-copies.ts";
import { type Row, type Versions } from "./private-versions.ts";
import { takingBack } from "./private-withdrawals.ts";
import { type Effect, partsOf, takenBackAmong } from "./taken-back-rules.ts";
import { reversed } from "./undo-records.ts";
import { changeKey } from "./unpublished-uses.ts";

// The changes in the user's open change sets that hold a private change still to submit, in the order
// made.
const readHoldingSets = (transaction: Transaction, userId: string) =>
  transaction
    .select({
      change: changes,
      kind: changeSets.kind,
      roleId: changeSets.madeAsRoleId,
      undoes: changeSets.undoes,
      held: stillHeld(userId),
      givenUp: wasGivenUp,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        openChangeSets(userId),
        inArray(
          changes.changeSetId,
          transaction
            .select({ id: changes.changeSetId })
            .from(changes)
            .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
            .where(stillToSubmit(userId)),
        ),
      ),
    )
    .orderBy(...madeInOrder);

// What submitting a user's private change, as the versions given make it, does to a field for
// everyone, worked out once for each private change asked about.
function effectsOf(actor: Actor, versions: Versions) {
  const found = new Map<Row, ReadonlyMap<string, Effect>>();
  return (row: Row, field: string): Effect | undefined => {
    const effects =
      found.get(row) ??
      new Map(
        reversed(takingBack(versions, row, actor.dataClasses)).map(
          ({ field, oldValue, newValue, tier, peopleDays = null }) => [
            field,
            { oldValue, newValue, tier, peopleDays },
          ],
        ),
      );
    found.set(row, effects);
    return effects.get(field);
  };
}

// The change sets to publish as the private changes going are submitted, given those as they
// publish: each with no other change still to submit. One holding changes taken back too is replaced
// by a copy of each part, and one holding nothing else is left private. Read before the private
// changes are removed, since they say which changes are still held.
export async function partSubmitted(
  transaction: Transaction,
  actor: Actor,
  going: readonly Row[],
  submitted: { versions: Versions; rows: readonly Row[] },
): Promise<string[]> {
  const userId = actor.user.id;
  const leaving = new Set(going.map(changeKey));
  const read = await readHoldingSets(transaction, userId);
  const waiting = new Set(
    read
      .filter(
        ({ change, held }) =>
          change.draft && held && !leaving.has(changeKey(change)),
      )
      .map(({ change }) => change.changeSetId),
  );
  const closing = read.filter(({ change }) => !waiting.has(change.changeSetId));
  const taken = takenBackAmong(
    closing.map(({ change, kind, undoes, held, givenUp }) => ({
      ...change,
      undoes,
      held,
      givenUp,
      noValue: recordsMadeWith(change),
      discards: endsDraft({ kind, keepsDraft: change.keepsDraft }, makerKinds),
    })),
    new Map(submitted.rows.map((row) => [changeKey(row), row])),
    effectsOf(actor, submitted.versions),
  );
  const sets = new Map<string, { set: PartedSet; saved: StoredChange[] }>();
  for (const { change, kind, roleId, undoes } of closing) {
    const id = change.changeSetId;
    const held = sets.get(id) ?? {
      set: { id, kind, roleId, undoes },
      saved: [],
    };
    held.saved.push(change);
    sets.set(id, held);
  }
  const published: string[] = [];
  for (const { set, saved } of sets.values()) {
    const { standing, back, asMade } = partsOf(saved, taken);
    if (standing.length === 0) continue;
    if (asMade) {
      published.push(set.id);
      continue;
    }
    // The copy published comes first, as replacedAtSubmit tells the two from the change set copied.
    const copy = await copyPart(transaction, userId, set, standing);
    await copyPart(transaction, userId, set, back);
    // A copy of changes is never null.
    published.push(copy as string);
  }
  return published;
}

// Marks the change sets given published. In a subselect, clock_timestamp() is read once, so all have
// one time.
export async function markPublished(
  transaction: Transaction,
  ids: readonly string[],
): Promise<void> {
  await transaction
    .update(changeSets)
    .set({ private: false, publishedAt: sql`(SELECT clock_timestamp())` })
    .where(inArray(changeSets.id, [...ids]));
}
