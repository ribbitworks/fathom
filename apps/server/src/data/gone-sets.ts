// SPDX-License-Identifier: Apache-2.0

// The private change sets a record gone, or a submit, leaves closed or replaced, judged by the change
// set read (`change_sets`), the withdrawals of its maker's changes as records went, and its copies.
// Part of the data access layer.

import { changeSets, type ChangeSetKind } from "@fathom/db";
import { and, eq, not, or, type SQL, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { listedKinds } from "./change-set-kinds.ts";

const goneKind: ChangeSetKind = "gone";

// A withdrawal, as `gone`, of the change set's maker's changes, made after it.
const goneLater = sql`gone.kind = ${goneKind} AND gone.made_by = ${changeSets.madeBy} AND gone.made_at > ${changeSets.madeAt}`;

// The change set changed a record the withdrawal, as `gone`, took back.
const changedTaken = sql`EXISTS (SELECT 1 FROM fathom.changes AS own JOIN fathom.changes AS taken ON taken.record_type = own.record_type AND taken.record_id = own.record_id WHERE own.change_set_id = ${changeSets.id} AND taken.change_set_id = gone.id)`;

// The change set changed a record the withdrawal, as `gone`, didn't take back.
const changedKept = sql`EXISTS (SELECT 1 FROM fathom.changes AS own WHERE own.change_set_id = ${changeSets.id} AND NOT EXISTS (SELECT 1 FROM fathom.changes AS taken WHERE taken.change_set_id = gone.id AND taken.record_type = own.record_type AND taken.record_id = own.record_id))`;

// No discard of everything by the maker came between the change set and the withdrawal, as `gone`,
// so the change set was still open when it was made.
const openUntilGone = sql`NOT EXISTS (SELECT 1 FROM fathom.change_sets AS ending WHERE ending.made_by = gone.made_by AND ending.kind IN (${listedKinds(({ endsOpen }) => endsOpen)}) AND ending.made_at > ${changeSets.madeAt} AND ending.made_at < gone.made_at)`;

// Whether a change set of its maker's changed a record that a later withdrawal of theirs, as the
// record went, took back. A private one is then never published, since what it changed is gone.
export const closedByGone: SQL = sql`EXISTS (SELECT 1 FROM fathom.change_sets AS gone WHERE ${goneLater} AND ${changedTaken})`;

// Whether a private change set, open when a withdrawal of its maker's as a record went took back
// some of its changes but not all, was replaced then by two copies made at its time: one of the
// changes withdrawn, never published, and one of the rest, published as any. So nobody sees it.
export const replacedAsGone: SQL = sql`(${changeSets.private} AND ${changeSets.kind} IN (${listedKinds(({ publishedNext }) => publishedNext)}) AND EXISTS (SELECT 1 FROM fathom.change_sets AS gone WHERE ${goneLater} AND ${openUntilGone} AND ${changedTaken} AND ${changedKept}))`;

// The published copy, as `copy`, of the change set's changes submitted, made at its time.
const submittedCopy = sql`fathom.change_sets AS copy JOIN fathom.changes AS copied ON copied.change_set_id = copy.id JOIN fathom.changes AS own ON own.record_type = copied.record_type AND own.record_id = copied.record_id AND own.field = copied.field AND own.id < copied.id WHERE copy.made_by = ${changeSets.madeBy} AND copy.kind = ${changeSets.kind} AND copy.made_at = ${changeSets.madeAt} AND NOT copy.private AND own.change_set_id = ${changeSets.id}`;

// Whether a private change set, some of whose changes were taken back before its maker submitted the
// rest, was replaced then by copies made at its time: the first of those submitted, published, and
// any other of those taken back, never published. So nobody sees it, and nothing copies it again.
export const replacedAtSubmit: SQL = sql`(${changeSets.private} AND EXISTS (SELECT 1 FROM ${submittedCopy}))`;

// The published copy that replaced a private change set, null when none did.
export const publishedCopyId = sql<
  string | null
>`CASE WHEN ${changeSets.private} THEN (SELECT copy.id FROM ${submittedCopy} LIMIT 1) END`;

// Whether a change is in the private copy of changes taken back from the change set named, which
// shares its time, and so isn't a change since.
export const partedFrom = (changeSetId: string): SQL =>
  sql`(${changeSets.private} AND EXISTS (SELECT 1 FROM fathom.change_sets AS published WHERE published.id = ${changeSetId} AND NOT published.private AND published.made_by = ${changeSets.madeBy} AND published.kind = ${changeSets.kind} AND published.made_at = ${changeSets.madeAt}))`;

// The change sets the actor may see: all but those holding other users' unpublished changes, and
// those replaced by their copies.
export const seenSets = (actor: Actor) =>
  or(
    eq(changeSets.private, false),
    and(
      eq(changeSets.madeBy, actor.user.id),
      not(replacedAsGone),
      not(replacedAtSubmit),
    ),
  );
