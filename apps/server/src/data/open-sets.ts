// SPDX-License-Identifier: Apache-2.0

// Which private change sets, and which changes in them, a user still has to submit. Part of the data
// access layer.

import { changes, changeSets } from "@fathom/db";
import { and, eq, inArray, not, type SQL, sql } from "drizzle-orm";
import { kindsWhere, listedKinds } from "./change-set-kinds.ts";
import { closedByGone, replacedAtSubmit } from "./gone-sets.ts";

const publishedNext = kindsWhere((rules) => rules.publishedNext);
const endingOpen = listedKinds(({ endsOpen }) => endsOpen);

// The change sets holding a user's unpublished changes since they last discarded them all, of which
// publishing publishes those still held; those before are discarded, so are never published, and so
// is one that changed a record gone, whose changes to it were withdrawn with it. Fields given up on
// publishing, and changes withdrawn because their record went, stay in their maker's own history,
// never published and never counted as changing a draft; withdrawing those closes no other set.
export function openChangeSets(userId: string): SQL {
  return and(
    eq(changeSets.private, true),
    eq(changeSets.madeBy, userId),
    inArray(changeSets.kind, publishedNext),
    sql`${changeSets.madeAt} > coalesce((SELECT max(withdrawn.made_at) FROM fathom.change_sets AS withdrawn WHERE withdrawn.made_by = ${userId} AND withdrawn.kind IN (${endingOpen})), '-infinity')`,
    not(closedByGone),
    not(replacedAtSubmit),
  ) as SQL;
}

// Whether a user's private change to a record, read in an open change set, is still part of what they
// would submit: their private change to the record began no later. One they took back stays in its
// change set, which is then never published.
export const stillHeld = (userId: string): SQL<boolean> =>
  sql<boolean>`EXISTS (SELECT 1 FROM fathom.private_changes AS holding WHERE holding.user_id = ${userId} AND holding.record_type = ${changes.recordType} AND holding.record_id = ${changes.recordId} AND holding.since <= ${changeSets.madeAt})`;

// Whether a change is a step of the user's, taken back on submitting, that the change set named
// records again as part of one change to its field: in their private change set, no longer held, to
// a field that change set changes in a change made later. Never published, so nobody else saw it.
export const foldedInto = (changeSetId: string, userId: string): SQL =>
  sql`(${changeSets.private} AND ${changeSets.madeBy} = ${userId} AND NOT ${stillHeld(userId)} AND EXISTS (SELECT 1 FROM fathom.changes AS restated WHERE restated.change_set_id = ${changeSetId} AND restated.record_type = ${changes.recordType} AND restated.record_id = ${changes.recordId} AND restated.field = ${changes.field} AND restated.id > ${changes.id}))`;

// A user's private changes to drafts still to submit. None was made before the earliest they hold,
// which leaves out change sets taken back long ago without judging each.
export const stillToSubmit = (userId: string): SQL =>
  and(
    openChangeSets(userId),
    eq(changes.draft, true),
    sql`${changeSets.madeAt} >= (SELECT min(holding.since) FROM fathom.private_changes AS holding WHERE holding.user_id = ${userId})`,
    stillHeld(userId),
  ) as SQL;
