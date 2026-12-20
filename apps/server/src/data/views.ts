// SPDX-License-Identifier: Apache-2.0

// Saved views of each table that keeps them, in the data access layer: reading those a user may
// see, and saving, changing, sharing, and deleting them, each change in the change history.

import { type Database, lockNamed, type Reader, savedViews } from "@fathom/db";
import {
  classesOfView,
  draftFilterKey,
  isFixedTable,
  keyColumnKey,
  type TableKeys,
  viewWith,
  inPlacesOf,
  type ListedView,
  opensWith,
  privatePageOfTable,
  type SavedViewChange,
  type SavedViewRequest,
  builtInColumnsFrom,
  seesBuiltInColumn,
  seesView,
  sharesViews,
  type Tier,
  type UnusableView,
  viewChoicesOf,
  viewColumnKeys,
  viewGroupings,
  type ViewDefinition,
  viewDefinitionSchema,
  viewScopeSchema,
  type ViewTable,
  daysSeenBy,
  keptDaySent,
  nameTaken,
  noSuch,
} from "@fathom/shared";
import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { type Actor, mostSensitive, seesHiresStart } from "../access.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../errors.ts";
import {
  type Change,
  changesBetween,
  recordChanges,
  refusingDuplicates,
  type Saved,
  type Transaction,
} from "./changes.ts";
import { seesColumn, seesPrivateColumn } from "./column-types.ts";
import { checkedPage } from "./private-page-reads.ts";
import { readToday } from "./today.ts";
import {
  readViewColumns,
  type ViewColumns,
  viewRulesOf,
} from "./view-tables.ts";

const noView = noSuch("view");
const duplicateView = nameTaken("view");
export const notYours =
  "Only the view's maker, or a role that shares views on its table, can change it.";
export const notSharer = "This role can't share views on this table.";
export const notMaker =
  "Only the view's maker can share it or stop sharing it.";
export const notSharedViewMaker =
  "This role can't save shared views on this table.";
const hiddenColumns = "Choose only columns this role can see.";
const unknownChoices = "Choose only what this page offers.";

export type ViewRow = typeof savedViews.$inferSelect;

const viewFields = [
  "tableName",
  "name",
  "scope",
  "definition",
  "createdBy",
] as const;

// What a view is checked against: its table's rules and columns.
export interface Table {
  name: ViewTable;
  columns: ViewColumns;
}

const rulesOf = (table: Table) => viewRulesOf(table.name);

// A table and its columns, with those the viewer sees in drafts too.
export async function readTable(
  reader: Reader,
  name: ViewTable,
  viewer: string,
): Promise<Table> {
  // The table asked for is always found.
  return (await readTables(reader, [name], viewer)).get(name) as Table;
}

// The same for several tables at once, by name.
export async function readTables(
  reader: Reader,
  names: readonly ViewTable[],
  viewer: string,
): Promise<Map<ViewTable, Table>> {
  const columns = await readViewColumns(reader, names, viewer);
  return new Map(
    Array.from(columns, ([name, its]) => [name, { name, columns: its }]),
  );
}

export const opensTable = (actor: Actor, name: ViewTable | undefined) =>
  name !== undefined && opensWith(viewRulesOf(name).opens, actor);

// A table's views are kept from those who don't open its page, as the page is. For anyone but its
// maker, a private page is not there.
export async function requireOpens(
  reader: Reader,
  actor: Actor,
  name: ViewTable,
): Promise<void> {
  if (!isFixedTable(name)) {
    await checkedPage(reader, actor, privatePageOfTable(name), false);
  } else if (!opensTable(actor, name)) {
    throw new ForbiddenError();
  }
}

// A view as stored, read back through the same checks as the page address.
function definitionOf(row: Pick<ViewRow, "definition">): ViewDefinition {
  return viewDefinitionSchema.parse(row.definition);
}

const knows = (table: Table, key: string) =>
  table.columns.open || key === keyColumnKey || table.columns.classed.has(key);

const groupingNeed = (table: Table, grouping: string) =>
  rulesOf(table).groupingNeeds?.get(grouping);

// Whether the table groups by a key: one of its columns, or a grouping with a need of its own.
const groups = (table: Table, grouping: string) =>
  knows(table, grouping) || groupingNeed(table, grouping) !== undefined;

// Whether the actor sees a column of a view's table: any column the table lists, by the shared rule
// and any need of a built-in column of its own. Start keeps its place for those who see the hiring
// plan, but a column worked out from it needs people's start dates.
export const seesViewColumn = (
  actor: Actor,
  table: Table,
  key: string,
): boolean =>
  seesViewColumnBy(actor, table, key) ||
  (seesHiresStart(actor, key) && table.columns.classed.has(key));

const seesViewColumnBy = (actor: Actor, table: Table, key: string): boolean => {
  const column = table.columns.classed.get(key);
  return (
    column === undefined ||
    (seesBuiltInColumn(actor.permissions, key) &&
      (builtInColumnsFrom.get(key) ?? []).every((from) =>
        seesViewColumnBy(actor, table, from),
      ) &&
      (column.table === "private"
        ? seesPrivateColumn(actor, {
            tier: column.tier,
            linkedTable: column.linkedTable,
          })
        : seesColumn(actor, {
            tableName: column.table,
            tier: column.tier,
            linkedTable: column.linkedTable,
          })))
  );
};

// Whether the actor sees a grouping: its column, and the class its need, if any, is kept in.
export function seesGrouping(actor: Actor, table: Table, grouping: string) {
  const need = groupingNeed(table, grouping);
  return (
    seesViewColumn(actor, table, grouping) &&
    (need === undefined || seesView(need.view, actor))
  );
}

// The classes a view's columns and groupings are kept in; a deleted column is ignored, as it is in
// the page address.
export function usedTiers(
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
): Tier[] {
  return [
    ...viewColumnKeys(definition).flatMap((key) => {
      const column = table.columns.classed.get(key);
      return column === undefined ? [] : [column.tier];
    }),
    ...viewGroupings(definition).flatMap((grouping) => {
      const need = groupingNeed(table, grouping);
      return need === undefined ? [] : classesOfView(need.view, actor);
    }),
  ];
}

// What a view uses that the actor may not see: the columns it filters, sorts, or breaks down by,
// and its groupings, by name.
function missingFor(
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
): UnusableView["missing"] {
  const groupings = viewGroupings(definition);
  const unseen = (key: string) => !seesViewColumn(actor, table, key);
  const nameOf = (key: string) =>
    // Only a column with a class, which is named, goes unseen.
    (table.columns.classed.get(key) as { name: string }).name;
  return {
    columns: viewColumnKeys(definition)
      .filter((key) => !groupings.includes(key) && unseen(key))
      .map(nameOf),
    groupings: groupings.flatMap((grouping) => {
      if (seesGrouping(actor, table, grouping)) return [];
      // A grouping missing for want of a need's class has a need; any other is a column.
      return [groupingNeed(table, grouping)?.name ?? nameOf(grouping)];
    }),
  };
}

const usable = (missing: UnusableView["missing"]) =>
  missing.columns.length === 0 && missing.groupings.length === 0;

export const sees = (actor: Actor, table: Table, definition: ViewDefinition) =>
  usable(missingFor(actor, table, definition));

export const makesSharedViews = (actor: Actor, name: ViewTable) =>
  sharesViews(name, actor.permissions);

// Whether the actor may rename, update, or delete a view.
export const mayChange = (
  actor: Actor,
  name: ViewTable,
  createdBy: string,
  scope: string,
): boolean =>
  createdBy === actor.user.id ||
  (scope === "shared" && makesSharedViews(actor, name));

export const mayShare = (actor: Actor, name: ViewTable, createdBy: string) =>
  createdBy === actor.user.id && makesSharedViews(actor, name);

export const isOthersPersonal = (
  actor: Actor,
  row: Pick<ViewRow, "createdBy" | "scope">,
) => row.scope === "personal" && row.createdBy !== actor.user.id;

const isOwnPersonal = (actor: Actor, row: ViewRow) =>
  row.scope === "personal" && row.createdBy === actor.user.id;

// The widths a view sets for columns the actor may see, or, given `seen` false, for those they may
// not.
function widthsSeen(
  actor: Actor,
  table: Table,
  widths: Record<string, number> | undefined,
  seen: boolean,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(widths ?? {}).filter(
      ([key]) => seesViewColumn(actor, table, key) === seen,
    ),
  );
}

// A view's column added up, kept while it is nothing or a column that passes the test given.
const keptSum = (
  sum: string | undefined,
  kept: (key: string) => boolean,
): string | undefined =>
  sum === undefined || sum === "" || kept(sum) ? sum : undefined;

// What a table has, by key: its columns, and the groupings it offers.
export const tableKeys = (table: Table): TableKeys => ({
  column: (key) => knows(table, key),
  grouping: (key) => groups(table, key),
});

// The view as a reader is sent it: without filters, sorts, breakdowns, sums, and groupings on columns
// deleted since it was saved, nor the order, hidden or shown columns, or widths of columns the
// reader may not see. None of those reveals a value, so a view keeps them for columns others may
// not see, and for any the table no longer has. Every reader is sent the unit and decimal places
// each column is shown in, and the rows on the timeline, which name records by key or identifier
// and reveal no value either; a page draws only those whose records its reader sees.
export function sentTo(
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
): ViewDefinition {
  const kept = viewWith(definition, tableKeys(table));
  const seen = (key: string) => seesViewColumn(actor, table, key);
  return stored({
    search: kept.search,
    show: kept.show,
    filters: kept.filters,
    sort: kept.sort,
    breakdown: kept.breakdown,
    sum: kept.sum,
    grouping: kept.grouping,
    thenBy: kept.thenBy,
    groupsReversed: kept.groupsReversed,
    frozen: kept.frozen,
    order: kept.order?.filter(seen),
    hidden: kept.hidden?.filter(seen),
    shown: kept.shown?.filter(seen),
    widths: kept.widths && widthsSeen(actor, table, kept.widths, true),
    units: kept.units,
    places: kept.places,
    retired: kept.retired,
    choices: kept.choices,
    onTimeline: kept.onTimeline,
  });
}

// The day a view keeps, as the actor is sent it.
export const dayFor = (
  actor: Actor,
  table: Table,
  day: string | undefined,
  today: string,
) => keptDaySent(table.name, day, today, daysSeenBy(actor));

function toListedView(
  row: ViewRow,
  actor: Actor,
  table: Table,
  today: string,
): ListedView {
  const definition = definitionOf(row);
  const day = dayFor(actor, table, definition.day, today);
  const missing = missingFor(actor, table, definition);
  if (!usable(missing)) return { id: row.id, name: row.name, missing };
  return {
    id: row.id,
    name: row.name,
    scope: viewScopeSchema.parse(row.scope),
    definition: {
      ...sentTo(actor, table, definition),
      ...(day === undefined ? {} : { day }),
    },
    canChange: mayChange(actor, table.name, row.createdBy, row.scope),
    canShare: mayShare(actor, table.name, row.createdBy),
  };
}

// The saved views of a table the actor may see, by name, with their own personal views they may no
// longer use.
export async function readViews(
  reader: Reader,
  actor: Actor,
  name: ViewTable,
): Promise<ListedView[]> {
  await requireOpens(reader, actor, name);
  const table = await readTable(reader, name, actor.user.id);
  const today = await readToday(reader);
  const rows = await reader
    .select()
    .from(savedViews)
    .where(
      and(
        eq(savedViews.tableName, name),
        or(
          eq(savedViews.scope, "shared"),
          eq(savedViews.createdBy, actor.user.id),
        ),
      ),
    )
    .orderBy(asc(sql`lower(${savedViews.name})`), asc(savedViews.id));
  return rows
    .filter(
      (row) =>
        isOwnPersonal(actor, row) || sees(actor, table, definitionOf(row)),
    )
    .map((row) => toListedView(row, actor, table, today));
}

// Refuses a view that filters, sorts, breaks down, or groups at either level by a column the actor
// may not see, or that the table does not have, or whose groupings need data they may not see, or
// with choices its page doesn't offer, and returns the most sensitive class it uses. A view may filter on drafts too,
// which is General, since each user is sent only the drafts they may see, but not sort or break down
// by them.
export function requireSeen(
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
): Tier {
  const unknown = (key: string) => !knows(table, key);
  const filters = Object.keys(definition.filters ?? {});
  const sort = (definition.sort ?? []).map((level) => level.replace(/^-/, ""));
  if (
    filters.some((key) => unknown(key) && key !== draftFilterKey) ||
    sort.some(unknown) ||
    (definition.breakdown ?? []).some(unknown) ||
    keptSum(definition.sum, (key) => !unknown(key)) !== definition.sum ||
    viewGroupings(definition).some((grouping) => !groups(table, grouping)) ||
    !sees(actor, table, definition)
  ) {
    throw new BadRequestError(hiddenColumns);
  }
  const choices = viewChoicesOf(table.name);
  if (
    definition.choices !== undefined &&
    !choices.safeParse(definition.choices).success
  ) {
    throw new BadRequestError(unknownChoices);
  }
  return mostSensitive(usedTiers(actor, table, definition));
}

// Refuses a day kept on a table that keeps none, or one the actor's role doesn't see people on.
export function requireDaySeen(
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
  today: string,
): void {
  const { day } = definition;
  if (day !== undefined && dayFor(actor, table, day, today) !== day) {
    throw new BadRequestError(unknownChoices);
  }
}

// A view as stored, leaving out what is not set.
export function stored(definition: ViewDefinition): ViewDefinition {
  return JSON.parse(JSON.stringify(definition)) as ViewDefinition;
}

const viewChanges = (
  id: string,
  action: Change["action"],
  before: ViewRow | undefined,
  after: ViewRow | undefined,
  tier: Tier,
) =>
  changesBetween(
    "saved-view",
    id,
    action,
    before,
    after,
    viewFields,
    () => tier,
  );

// Refuses a shared view's name that another shared view of its table the actor sees has, ignoring
// letter case, with the refusal given. Names are unique only among the shared views each saver sees,
// so a name taken by a view kept from them never tells them it exists. The table's shared names are
// locked until the change is made, so two savers checking one name at once take turns.
export async function refuseSeenSharedName(
  transaction: Transaction,
  actor: Actor,
  table: Table,
  view: Pick<ViewRow, "id" | "name">,
  refusal: string,
): Promise<void> {
  await lockNamed(transaction, `shared-views:${table.name}`);
  const named = await transaction
    .select({ definition: savedViews.definition })
    .from(savedViews)
    .where(
      and(
        eq(savedViews.tableName, table.name),
        eq(savedViews.scope, "shared"),
        sql`lower(${savedViews.name}) = lower(${view.name})`,
        ne(savedViews.id, view.id),
      ),
    );
  if (named.some((row) => sees(actor, table, definitionOf(row)))) {
    throw new ConflictError(refusal);
  }
}

export async function createView(
  database: Database,
  actor: Actor,
  name: ViewTable,
  request: SavedViewRequest,
): Promise<Saved<ListedView>> {
  await requireOpens(database, actor, name);
  if (request.scope === "shared" && !makesSharedViews(actor, name)) {
    throw new ForbiddenError(notSharedViewMaker);
  }
  const row: ViewRow = {
    id: randomUUID(),
    tableName: name,
    name: request.name,
    scope: request.scope,
    definition: stored(request.definition),
    createdBy: actor.user.id,
  };
  return refusingDuplicates(duplicateView, () =>
    database.transaction(async (transaction) => {
      const table = await readTable(transaction, name, actor.user.id);
      const tier = requireSeen(actor, table, request.definition);
      const today = await readToday(transaction);
      requireDaySeen(actor, table, request.definition, today);
      if (row.scope === "shared") {
        await refuseSeenSharedName(
          transaction,
          actor,
          table,
          row,
          duplicateView,
        );
      }
      await transaction.insert(savedViews).values(row);
      const changeSetId = await recordChanges(
        transaction,
        actor,
        viewChanges(row.id, "created", undefined, row, tier),
      );
      return { result: toListedView(row, actor, table, today), changeSetId };
    }),
  );
}

// The view, locked for a change, with its table, once the actor is known to see and may change it.
// Its maker may rename or delete their own personal view they may no longer use, and nothing else.
async function lockView(
  transaction: Transaction,
  actor: Actor,
  name: ViewTable,
  id: string,
): Promise<{ row: ViewRow; table: Table; usable: boolean }> {
  await requireOpens(transaction, actor, name);
  const [row] = await transaction
    .select()
    .from(savedViews)
    .where(and(eq(savedViews.id, id), eq(savedViews.tableName, name)))
    .for("update");
  const table = await readTable(transaction, name, actor.user.id);
  if (row === undefined || isOthersPersonal(actor, row)) {
    throw new NotFoundError(noView);
  }
  const seen = sees(actor, table, definitionOf(row));
  if (!seen && !isOwnPersonal(actor, row)) throw new NotFoundError(noView);
  if (!mayChange(actor, name, row.createdBy, row.scope)) {
    throw new ForbiddenError(notYours);
  }
  return { row, table, usable: seen };
}

// Renames a view, saves a new view over it, shares it or takes it back, or any of these.
export async function updateView(
  database: Database,
  actor: Actor,
  name: ViewTable,
  id: string,
  change: SavedViewChange,
): Promise<Saved<ListedView>> {
  return refusingDuplicates(duplicateView, () =>
    database.transaction(async (transaction) => {
      const {
        row: before,
        table,
        usable: canApply,
      } = await lockView(transaction, actor, name, id);
      if (
        !canApply &&
        (change.definition !== undefined || change.scope !== undefined)
      ) {
        throw new NotFoundError(noView);
      }
      if (
        change.scope !== undefined &&
        change.scope !== before.scope &&
        !mayShare(actor, name, before.createdBy)
      ) {
        throw new ForbiddenError(
          makesSharedViews(actor, name) ? notMaker : notSharer,
        );
      }
      const today = await readToday(transaction);
      if (change.definition !== undefined) {
        requireDaySeen(actor, table, change.definition, today);
      }
      // The actor was not sent the order, hidden or shown columns, or widths of columns they may not
      // see, or a day their role doesn't see, so keeps those already set.
      const keepingUnseen = (row: ViewRow, definition: ViewDefinition) => {
        const kept = definitionOf(row);
        const unseenDay =
          dayFor(actor, table, kept.day, today) === undefined
            ? kept.day
            : undefined;
        const unseen = (key: string) => !seesViewColumn(actor, table, key);
        const widths = {
          ...widthsSeen(actor, table, kept.widths, false),
          ...definition.widths,
        };
        const keptUnseen = (
          before: readonly string[] | undefined,
          after: readonly string[] | undefined,
        ) => {
          const keys = [
            ...new Set([...(before ?? []).filter(unseen), ...(after ?? [])]),
          ];
          return keys.length === 0 ? undefined : keys;
        };
        return {
          ...definition,
          order:
            definition.order &&
            inPlacesOf(
              (kept.order ?? []).filter(
                (key) =>
                  definition.order?.includes(key) === true || unseen(key),
              ),
              definition.order,
            ),
          hidden: keptUnseen(kept.hidden, definition.hidden),
          shown: keptUnseen(kept.shown, definition.shown),
          widths: Object.keys(widths).length === 0 ? undefined : widths,
          day: definition.day ?? unseenDay,
        };
      };
      const after: ViewRow = {
        ...before,
        ...(change.name === undefined ? {} : { name: change.name }),
        ...(change.scope === undefined ? {} : { scope: change.scope }),
        ...(change.definition === undefined
          ? {}
          : { definition: stored(keepingUnseen(before, change.definition)) }),
      };
      const tier = mostSensitive([
        mostSensitive(usedTiers(actor, table, definitionOf(before))),
        change.definition === undefined
          ? "general"
          : requireSeen(actor, table, change.definition),
      ]);
      const changeSetId = await recordChanges(
        transaction,
        actor,
        viewChanges(id, "changed", before, after, tier),
      );
      if (changeSetId !== null) {
        // Sharing or taking back has no dialog to show which name is taken, so the refusal says.
        const refusal =
          after.scope === before.scope
            ? duplicateView
            : `Another ${after.scope} view is named ${after.name}.`;
        if (
          after.scope === "shared" &&
          (after.scope !== before.scope || after.name !== before.name)
        ) {
          await refuseSeenSharedName(transaction, actor, table, after, refusal);
        }
        await refusingDuplicates(refusal, async () =>
          transaction
            .update(savedViews)
            .set({
              name: after.name,
              scope: after.scope,
              definition: after.definition,
            })
            .where(eq(savedViews.id, id)),
        );
      }
      return { result: toListedView(after, actor, table, today), changeSetId };
    }),
  );
}

export async function deleteView(
  database: Database,
  actor: Actor,
  name: ViewTable,
  id: string,
): Promise<string | null> {
  return database.transaction(async (transaction) => {
    const { row, table } = await lockView(transaction, actor, name, id);
    await transaction.delete(savedViews).where(eq(savedViews.id, id));
    return recordChanges(
      transaction,
      actor,
      viewChanges(
        id,
        "deleted",
        row,
        undefined,
        mostSensitive(usedTiers(actor, table, definitionOf(row))),
      ),
    );
  });
}
