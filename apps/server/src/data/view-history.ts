// SPDX-License-Identifier: Apache-2.0

// Saved views' changes in the change history, in the data access layer: who sees them, and who may
// undo them.

import { changes, inChunks, type Reader, savedViews } from "@fathom/db";
import {
  fixedViewTableSchema,
  opensWith,
  pageNeeds,
  seesClass,
  type Tier,
  type ViewTable,
  viewDefinitionSchema,
  viewTableSchema,
} from "@fathom/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { type Actor, mostSensitive } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { changedSince } from "./undo-records.ts";
import {
  isOthersPersonal,
  makesSharedViews,
  mayChange,
  mayShare,
  notSharedViewMaker,
  notSharer,
  notYours,
  opensTable,
  readTable,
  readTables,
  refuseSeenSharedName,
  sees,
  type Table,
  usedTiers,
  type ViewRow,
} from "./views.ts";

// A view's table and the most sensitive class it uses now, as it is and as a change set held it, so
// undoing a change to a view on a column whose list has since become more sensitive needs that class.
export interface ViewNow {
  // Unknown for a view on a table Fathom no longer keeps views of, which nobody opens.
  table: ViewTable | undefined;
  tier: Tier;
  // Whether the actor sees every column and grouping each definition it has had uses.
  seen: boolean;
}

export async function viewNow(
  transaction: Transaction,
  actor: Actor,
  id: string,
  held: readonly unknown[],
): Promise<ViewNow> {
  // The view asked for is always found.
  return (await viewsNow(transaction, actor, new Map([[id, held]]))).get(
    id,
  ) as ViewNow;
}

// The same for several views at once, by identifier, as the change history needs. A view's table
// never changes, so a deleted view's is the one its history recorded.
export async function viewsNow(
  reader: Reader,
  actor: Actor,
  held: ReadonlyMap<string, readonly unknown[]>,
): Promise<Map<string, ViewNow>> {
  const ids = [...held.keys()];
  const current = new Map<string, Pick<ViewRow, "tableName" | "definition">>();
  for (const chunk of inChunks(ids)) {
    const rows = await reader
      .select({
        id: savedViews.id,
        tableName: savedViews.tableName,
        definition: savedViews.definition,
      })
      .from(savedViews)
      .where(inArray(savedViews.id, chunk));
    for (const row of rows) current.set(row.id, row);
    const recorded = await reader
      .select({
        recordId: changes.recordId,
        value: sql<unknown>`coalesce(${changes.newValue}, ${changes.oldValue})`,
      })
      .from(changes)
      .where(
        and(
          eq(changes.recordType, "saved-view"),
          eq(changes.field, "tableName"),
          inArray(changes.recordId, chunk),
        ),
      );
    for (const { recordId, value } of recorded) {
      if (!current.has(recordId)) {
        current.set(recordId, { tableName: String(value), definition: null });
      }
    }
  }
  const tables = await readTables(
    reader,
    [...current.values()].flatMap(
      ({ tableName }) => viewTableSchema.safeParse(tableName).data ?? [],
    ),
    actor.user.id,
  );
  const result = new Map<string, ViewNow>();
  for (const [id, definitions] of held) {
    const known = viewTableSchema.safeParse(current.get(id)?.tableName);
    if (!known.success) {
      result.set(id, { table: undefined, tier: "confidential", seen: false });
      continue;
    }
    const name = known.data;
    // Every view's table was read, just above.
    const table = tables.get(name) as Table;
    const read = [current.get(id)?.definition, ...definitions].flatMap(
      (definition) => viewDefinitionSchema.safeParse(definition).data ?? [],
    );
    result.set(id, {
      table: name,
      tier: mostSensitive(
        read.flatMap((definition) => usedTiers(actor, table, definition)),
      ),
      seen: read.every((definition) => sees(actor, table, definition)),
    });
  }
  return result;
}

// Whether the actor sees a change to a view: they open its page, see every class it has used, and
// see every column it has used, such as one linking to another table.
export const seesViewHistory = (
  actor: Actor,
  view: ViewNow,
  tiers: readonly Tier[],
) =>
  opensTable(actor, view.table) &&
  view.seen &&
  tiers.every((tier) => seesClass(actor.permissions, tier));

// Whether the actor opens any table's views, so the change history looks for changes to them.
export const opensAnyViews = (actor: Actor) =>
  opensWith(pageNeeds.mine, actor) ||
  fixedViewTableSchema.options.some((name) => opensTable(actor, name));

interface ViewHistory {
  createdBy: unknown;
  opening: unknown;
  scopes: { from: number; scope: unknown }[];
}

const scopeAt = (view: ViewHistory, id: number) =>
  view.scopes.reduce(
    (scope, change) => (change.from <= id ? change.scope : scope),
    view.opening,
  );

// Whether each change to the views given is kept from the actor: every change to another user's
// view that is personal now, as the history last recorded it, which it still holds once the view is
// deleted, and those made while a view now shared was personal, so sharing a view shows nothing of
// its private past. A name changed in the same request as sharing is recorded before the scope, so
// its old name stays kept too.
export async function readKeptViewChanges(
  reader: Reader,
  actor: Actor,
  ids: readonly string[],
): Promise<(change: { id: number; recordId: string }) => boolean> {
  const views = new Map<string, ViewHistory>(
    ids.map((id) => [id, { createdBy: undefined, opening: null, scopes: [] }]),
  );
  for (const chunk of inChunks([...ids])) {
    const rows = await reader
      .select({
        id: changes.id,
        recordId: changes.recordId,
        field: changes.field,
        oldValue: changes.oldValue,
        newValue: changes.newValue,
      })
      .from(changes)
      .where(
        and(
          eq(changes.recordType, "saved-view"),
          inArray(changes.field, ["scope", "createdBy"]),
          inArray(changes.recordId, chunk),
        ),
      )
      // Saved views are never drafted, so never copied as a record goes, and are made in the order
      // their changes are saved, which scopeAt compares by.
      .orderBy(asc(changes.id));
    for (const { id, recordId, field, oldValue, newValue } of rows) {
      // Every view asked for has its entry, made just above.
      const view = views.get(recordId) as ViewHistory;
      const value = newValue ?? oldValue;
      if (field === "createdBy") {
        view.createdBy = value;
      } else {
        view.opening ??= oldValue ?? newValue;
        view.scopes.push({ from: id, scope: value });
      }
    }
  }
  return ({ id, recordId }) => {
    const view = views.get(recordId) as ViewHistory;
    return (
      view.createdBy !== actor.user.id &&
      (scopeAt(view, Number.POSITIVE_INFINITY) === "personal" ||
        scopeAt(view, id) === "personal")
    );
  };
}

// Refuses to undo a change to a view unless the actor still opens its page and may change it: they
// made it, or it is shared and they may share views on its table. A view the undo puts back is
// checked against who made it and how it was kept. Undoing also needs what the undo does to the
// view's scope: sharing it or taking it back as for doing so directly, and putting back a deleted
// shared view as for saving one, its name too.
export async function requireViewUndo(
  transaction: Transaction,
  actor: Actor,
  id: string,
  name: ViewTable | undefined,
  old: ReadonlyMap<string, unknown>,
): Promise<void> {
  if (name === undefined || !opensTable(actor, name)) {
    throw new ForbiddenError();
  }
  const [row] = await transaction
    .select({
      createdBy: savedViews.createdBy,
      scope: savedViews.scope,
      name: savedViews.name,
    })
    .from(savedViews)
    .where(eq(savedViews.id, id));
  // A view its maker has since taken back: the undo is refused as changed since.
  if (row !== undefined && isOthersPersonal(actor, row)) return;
  const createdBy = row?.createdBy ?? old.get("createdBy");
  if (
    typeof createdBy !== "string" ||
    !mayChange(actor, name, createdBy, String(row?.scope ?? old.get("scope")))
  ) {
    throw new ForbiddenError(notYours);
  }
  const scopeBack = old.get("scope");
  if (row === undefined) {
    if (scopeBack === "shared" && !makesSharedViews(actor, name)) {
      throw new ForbiddenError(notSharedViewMaker);
    }
  } else if (
    typeof scopeBack === "string" &&
    !mayShare(actor, name, createdBy)
  ) {
    throw new ForbiddenError(notSharer);
  }
  // A shared view put back, or shared or renamed back, takes a name only no view the actor sees has.
  const back = namedBack(row, old);
  if (back?.scope === "shared") {
    await refuseSeenSharedName(
      transaction,
      actor,
      await readTable(transaction, name, actor.user.id),
      { id, name: back.name },
      changedSince,
    );
  }
}

// The name and scope undoing a change set puts back on a view, as it is now, or none when it puts
// neither back: all of a deleted view, which its change set held whole, and of one still there, the
// name or scope the change set changed. Undoing a view's making deletes it, so puts back nothing.
export function namedBack(
  row: Pick<ViewRow, "name" | "scope"> | undefined,
  old: ReadonlyMap<string, unknown>,
): Pick<ViewRow, "name" | "scope"> | undefined {
  if (old.get("name") === null) return undefined;
  if (row === undefined) {
    return { name: String(old.get("name")), scope: String(old.get("scope")) };
  }
  if (!old.has("name") && !old.has("scope")) return undefined;
  const back = (field: "name" | "scope") => {
    const value = old.get(field);
    if (typeof value === "string") return value;
    return field === "name" ? row.name : row.scope;
  };
  return { name: back("name"), scope: back("scope") };
}
