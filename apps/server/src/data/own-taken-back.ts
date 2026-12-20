// SPDX-License-Identifier: Apache-2.0

// Marking the changes a discard makes that take back its maker's own private change, from their
// private changes as the discard finds them. Part of the data access layer.

import { AsyncLocalStorage } from "node:async_hooks";
import { changes, type ChangeRecord, drafts, privateChanges } from "@fathom/db";
import { draftActionSchema, type Tier } from "@fathom/shared";
import { and, eq, or, sql } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import {
  daysHidden,
  discardRecordKey,
  rejectionsTaken,
  withOwnMarked,
} from "./discard-parts.ts";
import { noDraft } from "./draft-records.ts";
import { changesShared } from "./history-order.ts";

type Marking = <Made extends ChangeRecord>(made: readonly Made[]) => Made[];

// Set only while a discard is made, since each kind's discard removes the private changes it takes
// back before recording what it changed.
const marking = new AsyncLocalStorage<Marking>();

// Makes a discard, with the user's private changes and the submitted drafts under them read first,
// so the changes it records are marked as withOwnMarked sets out, with the days of a feature team's
// lead as daysHidden does, in the classes given, and the rejections it takes back as rejectionsTaken
// does.
export async function takingBackOwn<Result>(
  transaction: Transaction,
  userId: string,
  discard: () => Promise<Result>,
  teamTierOf: (field: string) => Tier,
): Promise<Result> {
  const own = await transaction
    .select({
      recordType: privateChanges.recordType,
      recordId: privateChanges.recordId,
      action: privateChanges.action,
      startedFrom: privateChanges.startedFrom,
      reason: privateChanges.reason,
      submittedAction: drafts.action,
      submittedFields: drafts.fields,
    })
    .from(privateChanges)
    .leftJoin(
      drafts,
      and(
        eq(drafts.recordType, privateChanges.recordType),
        eq(drafts.recordId, privateChanges.recordId),
      ),
    )
    .where(eq(privateChanges.userId, userId));
  if (own.length === 0) return discard();
  const submitted = new Map(
    own.flatMap(({ submittedAction, submittedFields, ...change }) =>
      submittedAction === null || submittedFields === null
        ? []
        : [
            [
              discardRecordKey(change),
              {
                action: draftActionSchema.parse(submittedAction),
                fields: submittedFields,
              },
            ] as const,
          ],
    ),
  );
  return marking.run((made) => {
    const marked = withOwnMarked(made, own, submitted);
    return [
      ...marked,
      ...daysHidden(made, own, submitted, teamTierOf),
      ...rejectionsTaken(marked, own),
    ];
  }, discard);
}

// Whether a discard takes anything from a submitted draft, rather than only its maker's own private
// changes: a value it held, or all of it where the maker's change already hid every value.
export async function takesSubmitted(
  transaction: Transaction,
  userId: string,
  changeSetId: string,
): Promise<boolean> {
  const taken = await transaction
    .select({ id: changes.id })
    .from(changes)
    .leftJoin(
      privateChanges,
      and(
        eq(privateChanges.recordType, changes.recordType),
        eq(privateChanges.recordId, changes.recordId),
        eq(privateChanges.userId, userId),
      ),
    )
    .where(
      and(
        eq(changes.changeSetId, changeSetId),
        changesShared,
        or(
          eq(changes.takesBackOwn, false),
          and(
            eq(privateChanges.action, noDraft.action),
            eq(privateChanges.fields, sql`'{}'::jsonb`),
          ),
        ),
      ),
    )
    .limit(1);
  return taken.length > 0;
}

// The changes a discard records, marked where takingBackOwn makes it.
export const markedInDiscard = <Made extends ChangeRecord>(
  made: readonly Made[],
): readonly Made[] => marking.getStore()?.(made) ?? made;
