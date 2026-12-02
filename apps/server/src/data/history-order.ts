// SPDX-License-Identifier: Apache-2.0

// The orders the change history's changes are read in. Part of the data access layer.

import { changes, changeSets } from "@fathom/db";
import { type AnyColumn, asc, desc, type SQL, sql } from "drizzle-orm";

// By their change set's time, then as saved, for every reader that takes a latest change or
// compares when changes were made, such as the history's names, undo and the unpublished list. A
// record gone parts a private change set into copies recorded later, which keep its time, so they
// stand where it stood rather than where they were saved.
export const madeInOrder = [asc(changeSets.madeAt), asc(changes.id)] as const;

export const latestFirst = [desc(changeSets.madeAt), desc(changes.id)] as const;

// When others could first see a change: when its change set was published, or saved when not
// private; while it is private, when it was saved, for ordering a reader's own drafts.
export const whenPublished =
  sql<Date>`coalesce(${changeSets.publishedAt}, ${changeSets.madeAt})`.mapWith(
    changeSets.madeAt,
  );

// By when others could first see them, then as made: the drafts each reader has seen, in turn, such
// as the scope history dates its changes by.
export const publishedInOrder = [asc(whenPublished), ...madeInOrder] as const;

// When a change set was made, and when others could first see it, in microseconds, for ordering
// changes as they count for who changed a draft.
export const timesOf = {
  madeAtMicros:
    sql<number>`(extract(epoch from ${changeSets.madeAt}) * 1000000)::bigint`.mapWith(
      Number,
    ),
  // Null while private. A change set saved before publish times were recorded counts from when it
  // was saved.
  publishedAtMicros: sql<
    number | null
  >`CASE WHEN ${changeSets.private} THEN NULL ELSE (extract(epoch from coalesce(${changeSets.publishedAt}, ${changeSets.madeAt})) * 1000000)::bigint END`.mapWith(
    Number,
  ),
};

// Whether a change was made after the last change of the change set named.
export const madeAfter = (changeSetId: string, lastChangeId: number): SQL =>
  sql`(${changeSets.madeAt}, ${changes.id}) > ((SELECT made_at FROM fathom.change_sets WHERE id = ${changeSetId}), ${lastChangeId})`;

// Where a change of the table given stands in the order changes were made, as madeInOrder sorts
// them, for comparing two changes, such as through aliases of the changes table.
export const placeOf = (table: {
  changeSetId: AnyColumn;
  id: AnyColumn;
}): SQL =>
  sql`((SELECT made_at FROM fathom.change_sets WHERE id = ${table.changeSetId}), ${table.id})`;
