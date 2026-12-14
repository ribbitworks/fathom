// SPDX-License-Identifier: Apache-2.0

// Moving and removing the allocations of people and planned hires, as a planned hire is filled or
// either is removed. Part of the data access layer.

import { allocations, drafts, inChunks, type Reader } from "@fathom/db";
import {
  addedMonths,
  allocationDraftsBlockingFill,
  type AllocationOnFill,
  heldAllocationsRefusal,
  sameWork,
} from "@fathom/shared";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { allocationFields, allocationKind } from "./allocation-kinds.ts";
import { type Change, changesBetween, type Transaction } from "./changes.ts";
import { draftMakers, everything } from "./draft-makers.ts";
import type { Recorded, Viewer } from "./draft-records.ts";
import { readDrafts } from "./drafts.ts";
import type { RecordRef } from "./private-gone.ts";
import { readsKind } from "./record-state.ts";
import { text } from "./reporting.ts";

const type = "allocation";

type AllocationRow = typeof allocations.$inferSelect;

const recorded = (row: AllocationRow) => row as unknown as Recorded;

const onFill = (id: string, record: Recorded): AllocationOnFill => ({
  id,
  personId: text(record.personId),
  plannedHireId: text(record.plannedHireId),
  featureId: text(record.featureId),
  activityId: text(record.activityId),
});

// The allocations of the people or planned hires given, live, and whether any of them, or any only
// drafted to be added, has a published draft.
async function allocationsOf(
  reader: Reader,
  column: "personId" | "plannedHireId",
  ids: readonly string[],
): Promise<{ rows: AllocationRow[]; drafted: boolean }> {
  const ofPerson = column === "personId";
  const rows = await reader
    .select()
    .from(allocations)
    .where(
      inArray(ofPerson ? allocations.personId : allocations.plannedHireId, [
        ...ids,
      ]),
    );
  const liveIds = rows.map(({ id }) => id);
  const [published] = await reader
    .select({ id: drafts.recordId })
    .from(drafts)
    .where(
      and(
        eq(drafts.recordType, type),
        or(
          liveIds.length === 0 ? undefined : inArray(drafts.recordId, liveIds),
          inArray(sql`${drafts.fields}->>${column}`, [...ids]),
        ),
      ),
    )
    .limit(1);
  return { rows, drafted: published !== undefined };
}

// Removes the allocations of the people or planned hires being removed, and returns the changes,
// refusing while any of them has a published draft, since it would be left with nobody.
export async function removeAllocationsOf(
  transaction: Transaction,
  column: "personId" | "plannedHireId",
  ids: readonly string[],
): Promise<Change[]> {
  if (ids.length === 0) return [];
  const { rows, drafted } = await allocationsOf(transaction, column, ids);
  if (drafted) {
    throw new ConflictError(
      "Someone being removed has allocations with drafts. Approve, reject, or discard those drafts first.",
    );
  }
  if (rows.length === 0) return [];
  await transaction.delete(allocations).where(
    inArray(
      allocations.id,
      rows.map(({ id }) => id),
    ),
  );
  return rows.flatMap((row) =>
    changesBetween(
      type,
      row.id,
      "deleted",
      recorded(row),
      undefined,
      allocationFields,
    ),
  );
}

// The allocations a fill of the planned hires given may remove, read before the fills are
// approved, so everyone's private changes to one are withdrawn, as for any record removed: the
// people's on work the hires' are on, since a fill adds its person's own to the hire's.
export async function allocationsOfHires(
  reader: Reader,
  hireIds: readonly string[],
): Promise<RecordRef[]> {
  if (hireIds.length === 0) return [];
  const work = await reader
    .select({
      featureId: allocations.featureId,
      activityId: allocations.activityId,
    })
    .from(allocations)
    .where(inArray(allocations.plannedHireId, [...hireIds]));
  return (
    await reader
      .select({ id: allocations.id })
      .from(allocations)
      .where(
        and(
          isNotNull(allocations.personId),
          or(
            inArray(
              allocations.featureId,
              work
                .map(({ featureId }) => featureId)
                .filter((id) => id !== null),
            ),
            inArray(
              allocations.activityId,
              work
                .map(({ activityId }) => activityId)
                .filter((id) => id !== null),
            ),
          ),
        ),
      )
  ).map(({ id }) => ({ recordType: type, recordId: id }));
}

// Refuses filling a planned hire while a draft of allocations the fill waits on remains, as the
// editor, when given, sees the drafts; it names who made them to an actor who reads allocations.
export async function refuseFillingInAllocationDrafts(
  reader: Reader,
  actor: Actor,
  hireId: string,
  personId: string | null,
  editor: Viewer,
): Promise<void> {
  const drafted = await readDrafts(reader, type, undefined, editor);
  const rows = await reader
    .select()
    .from(allocations)
    .where(eq(allocations.plannedHireId, hireId));
  for (const chunk of inChunks([...drafted.keys()])) {
    rows.push(
      ...(await reader
        .select()
        .from(allocations)
        .where(inArray(allocations.id, chunk))),
    );
  }
  const live = new Map(rows.map((row) => [row.id, row]));
  const blocking = allocationDraftsBlockingFill(
    [...drafted].map(([id, { fields }]) => {
      const row = live.get(id);
      return onFill(id, row === undefined ? fields : recorded(row));
    }),
    [...live.values()]
      .filter(({ plannedHireId }) => plannedHireId === hireId)
      .map((row) => onFill(row.id, recorded(row))),
    hireId,
    personId,
  );
  if (blocking.length === 0) return;
  const makers = readsKind(allocationKind, actor)
    ? await draftMakers(reader, type, blocking, everything, actor)
    : new Map<string, { madeBy: string | null }>();
  throw new ConflictError(
    heldAllocationsRefusal(
      [...makers.values()].map(({ madeBy }) => madeBy),
      blocking.length,
    ),
  );
}

// Moves the filled planned hire's allocations to the person who fills it, and returns the changes
// recording it. Months before the person starts are kept, as the allocation grid marks them and
// leaves them out of capacity. The person's own allocation on the same work is added to the hire's,
// which keeps its identifier, so a reader shown the hire until they start sees it unchanged.
export async function moveAllocationsOnFill(
  transaction: Transaction,
  hireId: string,
  personId: string,
): Promise<Change[]> {
  const { rows } = await allocationsOf(transaction, "plannedHireId", [hireId]);
  if (rows.length === 0) return [];
  const own = (await allocationsOf(transaction, "personId", [personId])).rows;
  const theirsOf = (row: AllocationRow) =>
    own.find((allocation) => sameWork(allocation, row));
  const added = rows.flatMap((row) => theirsOf(row) ?? []);
  const made: Change[] = [];
  if (added.length > 0) {
    await transaction.delete(allocations).where(
      inArray(
        allocations.id,
        added.map(({ id }) => id),
      ),
    );
    made.push(
      ...added.flatMap((theirs) =>
        changesBetween(
          type,
          theirs.id,
          "deleted",
          recorded(theirs),
          undefined,
          allocationFields,
        ),
      ),
    );
  }
  for (const row of rows) {
    const theirs = theirsOf(row);
    const moved = {
      personId,
      plannedHireId: null,
      months:
        theirs === undefined
          ? row.months
          : addedMonths(theirs.months, row.months),
    };
    await transaction
      .update(allocations)
      .set({ ...moved, filledFromHireId: hireId, filledFromMonths: row.months })
      .where(eq(allocations.id, row.id));
    made.push(
      ...changesBetween(
        type,
        row.id,
        "changed",
        recorded(row),
        recorded({ ...row, ...moved }),
        allocationFields,
      ),
    );
  }
  return made;
}
