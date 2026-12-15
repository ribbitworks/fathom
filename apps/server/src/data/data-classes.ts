// SPDX-License-Identifier: Apache-2.0

// The classes the organization keeps its data in, and moving built-in details, lists and columns
// between them. Part of the data access layer.

import {
  type Database,
  dataClasses as classesTable,
  type Reader,
} from "@fathom/db";
import {
  type ClassifiedField,
  classifiedFieldNames,
  classifiedFieldSchema,
  type DataClasses,
  defaultClasses,
  type Tier,
  needsClassify,
  whyNoMove,
} from "@fathom/shared";
import { sql } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { BadRequestError, ForbiddenError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { recordEvent } from "./history.ts";

// The class of each built-in detail: as stored once moved, or else its default. A class the server
// no longer knows is treated as the most sensitive, rather than trusted.
export async function readDataClasses(reader: Reader): Promise<DataClasses> {
  const rows = await reader.select().from(classesTable);
  const stored = new Map(rows.map((row) => [row.field, row.dataClass]));
  const classes = { ...defaultClasses };
  for (const field of classifiedFieldSchema.options) {
    if (stored.has(field)) {
      // The field is always one of the fixed fields.
      // eslint-disable-next-line security/detect-object-injection
      classes[field] = storedTier(stored.get(field));
    }
  }
  return classes;
}

// Refuses a role without Classify data, before what it would move is read.
export function requireClassify(actor: Actor): void {
  if (!actor.permissions.includes("data:classify")) {
    throw new ForbiddenError(needsClassify);
  }
}

export function requireMove(actor: Actor, from: Tier, to: Tier): void {
  const why = whyNoMove(actor.permissions, from, to);
  if (why !== undefined) throw new ForbiddenError(why);
}

// Records a move in the access history, naming what moved as it is named now.
export async function recordMove(
  transaction: Transaction,
  actor: Actor,
  moved: string,
  from: Tier,
  to: Tier,
): Promise<void> {
  await recordEvent(transaction, {
    actorId: actor.user.id,
    action: "data-class-moved",
    subjectId: null,
    details: { moved, dataClass: to, previousDataClass: from },
  });
}

export async function moveFieldClass(
  database: Database,
  actor: Actor,
  field: ClassifiedField,
  to: Tier,
  // Refuses the move where something classed by the detail would then show it to readers who
  // can't see it, such as a calculated column working out from it.
  refuseUsed: (
    transaction: Transaction,
    field: ClassifiedField,
    to: Tier,
    // The mover, whose own unpublished drafts count too.
    viewer: string,
  ) => Promise<void>,
): Promise<DataClasses> {
  requireClassify(actor);
  return database.transaction(async (transaction) => {
    // Two moves at once take turns, so each records the class it really moved from.
    await transaction.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended('fathom.data-classes', 0))`,
    );
    const classes = await readDataClasses(transaction);
    // The field is always one of the fixed fields.
    // eslint-disable-next-line security/detect-object-injection
    const from = classes[field];
    requireMove(actor, from, to);
    if (from === to) return classes;
    await refuseUsed(transaction, field, to, actor.user.id);
    await transaction
      .insert(classesTable)
      .values({ field, dataClass: to })
      .onConflictDoUpdate({
        target: classesTable.field,
        set: { dataClass: to },
      });
    // The field is always one of the fixed fields.
    // eslint-disable-next-line security/detect-object-injection
    await recordMove(transaction, actor, classifiedFieldNames[field], from, to);
    return { ...classes, [field]: to };
  });
}

// A list or column drafted with a class: a new one starts General, and takes another class in its
// draft only with Classify data; one already approved keeps its class in drafts, since it is moved
// on its own.
export function classifyDraft(
  actor: Actor,
  draft: { live: boolean; name: string; from: Tier; to: Tier },
): void {
  const { live, name, from, to } = draft;
  if (from === to) return;
  if (live) {
    throw new BadRequestError(
      `${name} is already approved, so its class changes at once, not in a draft.`,
    );
  }
  requireMove(actor, from, to);
}

// A list or column drafted to be added with a class beyond General is recorded as a move once
// approved, when its class first holds anything, named as it is then.
export async function recordAddedClass(
  transaction: Transaction,
  approver: Actor,
  moved: string,
  to: Tier,
): Promise<void> {
  if (to !== "general") {
    await recordMove(transaction, approver, moved, "general", to);
  }
}
