// SPDX-License-Identifier: Apache-2.0

// Marking the changes a discard makes that take back its maker's own private change, from their
// private changes as the discard finds them. Part of the data access layer.

import { AsyncLocalStorage } from "node:async_hooks";
import { type ChangeRecord, drafts, privateChanges } from "@fathom/db";
import { draftActionSchema, type Tier } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import {
  daysHidden,
  discardRecordKey,
  withOwnMarked,
} from "./discard-parts.ts";

type Marking = <Made extends ChangeRecord>(made: readonly Made[]) => Made[];

// Set only while a discard is made, since each kind's discard removes the private changes it takes
// back before recording what it changed.
const marking = new AsyncLocalStorage<Marking>();

// Makes a discard, with the user's private changes and the submitted drafts under them read first,
// so the changes it records are marked as withOwnMarked sets out, with the days of a feature team's
// lead as daysHidden does, in the classes given.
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
  return marking.run(
    (made) => [
      ...withOwnMarked(made, own, submitted),
      ...daysHidden(made, own, submitted, teamTierOf),
    ],
    discard,
  );
}

// The changes a discard records, marked where takingBackOwn makes it.
export const markedInDiscard = <Made extends ChangeRecord>(
  made: readonly Made[],
): readonly Made[] => marking.getStore()?.(made) ?? made;
