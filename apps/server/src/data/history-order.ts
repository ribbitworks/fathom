// SPDX-License-Identifier: Apache-2.0

// The orders the change history's changes are read in. Part of the data access layer.

import { changes, changeSets } from "@fathom/db";
import { asc, desc, type SQL, sql, type SQLWrapper } from "drizzle-orm";

// By their change set's time, then as saved, for every reader that takes a latest change or
// compares when changes were made, such as the history's names, undo and the unpublished list. A
// record gone, or submitting only some of its changes, parts a private change set into copies
// recorded later, which keep its time, so they stand where it stood rather than where they were
// saved.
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

// For a change in an undo, when the change set it undid was made, in microseconds.
export const undidMadeAtMicros = sql<
  number | null
>`(SELECT (extract(epoch from undid.made_at) * 1000000)::bigint FROM fathom.change_sets AS undid WHERE undid.id = ${changeSets.undoes})`.mapWith(
  Number,
);

// Whether a change was given up on publishing: a change given up names it.
export const wasGivenUp = sql<boolean>`EXISTS (SELECT 1 FROM fathom.changes AS back WHERE back.takes_back = ${changes.id})`;

// Whether a change is neither one given up on publishing, which is as if never made, nor the giving up.
export const notGivenUp = sql`(${changes.takesBack} IS NULL AND NOT ${wasGivenUp})`;

// Whether a change is part of a record's draft as others see it: not one by which a discard that left
// the draft waiting took back its maker's own private change, nor one that brings a team's later lead
// to today, whose day changes and not who leads.
export const changesShared = sql`(NOT (${changes.keepsDraft} AND ${changes.takesBackOwn})
  AND NOT (${changes.recordType} = 'feature-team' AND ${changes.field} = 'leadId' AND ${changes.oldValue} IS NOT DISTINCT FROM ${changes.newValue}))`;

// Whether a change took its field out of a draft a discard left waiting. Only a feature team's does,
// leaving a later part its maker isn't told of; a fill taken out of a draft counts as a change to it.
export const endsField = sql<boolean>`(${changes.keepsDraft} AND ${changes.recordType} = 'feature-team')`;

// Where a change stands in the order made, to compare with another's, from its change set's time and
// its own number.
export const placeMade = (madeAt: SQLWrapper, changeId: SQLWrapper): SQL =>
  sql`(${madeAt}, ${changeId})`;

// Whether a change was made after the last change of the change set named.
export const madeAfter = (changeSetId: string, lastChangeId: number): SQL =>
  sql`${placeMade(changeSets.madeAt, changes.id)} > ((SELECT made_at FROM fathom.change_sets WHERE id = ${changeSetId}), ${lastChangeId})`;

// Whether a change is someone else's published since the published change set named was made, though
// they may have begun it before. One given up on publishing, or undone before it was published,
// changed nothing others see.
export const publishedOver = (changeSetId: string): SQL =>
  sql`(${changeSets.publishedAt} > (SELECT made_at FROM fathom.change_sets WHERE id = ${changeSetId} AND NOT private)
    AND ${changeSets.madeBy} IS DISTINCT FROM (SELECT made_by FROM fathom.change_sets WHERE id = ${changeSetId})
    AND ${notGivenUp}
    AND NOT EXISTS (SELECT 1 FROM fathom.change_sets AS undo WHERE undo.published_at = ${changeSets.publishedAt} AND (undo.undoes = ${changeSets.id} OR undo.id = ${changeSets.undoes})))`;
