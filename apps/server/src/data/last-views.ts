// SPDX-License-Identifier: Apache-2.0

// The view each account last showed on each page with a Views menu, in the data access layer:
// reading and saving it, checked as a saved view is.

import { type Database, lastViews, type Reader, savedViews } from "@fathom/db";
import {
  type LastView,
  lastViewModeOf,
  type LastViews,
  type LastViewRequest,
  viewChoicesOf,
  type ViewDefinition,
  viewDefinitionSchema,
  type ViewPage,
  viewPageOf,
  viewPageSchema,
  viewTableSchema,
  viewWith,
} from "@fathom/shared";
import { and, eq, or } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { BadRequestError } from "../errors.ts";
import { readToday } from "./today.ts";
import {
  dayFor,
  opensTable,
  readTable,
  readTables,
  requireDaySeen,
  requireOpens,
  requireSeen,
  seesViewColumn,
  seesGrouping,
  sentTo,
  stored,
  type Table,
  tableKeys,
} from "./views.ts";

const otherPage = "Choose a table of this page.";
const unknownMode = "Choose a mode this page has.";

// A view with only the filters, sorts, breakdowns, sum and groupings on what the actor may see.
const seenParts = (
  actor: Actor,
  table: Table,
  definition: ViewDefinition,
): ViewDefinition =>
  viewWith(definition, {
    column: (key) => seesViewColumn(actor, table, key),
    grouping: (key) => seesGrouping(actor, table, key),
  });

interface LastViewRow {
  last: typeof lastViews.$inferSelect;
  // The saved view it started from, when one is named and still exists.
  saved: { scope: string; createdBy: string } | null;
}

// Whether the actor may still apply a saved view: a shared one, or their own.
const mayApply = (actor: Actor, saved: LastViewRow["saved"]) =>
  saved !== null &&
  (saved.scope === "shared" || saved.createdBy === actor.user.id);

// A last view as the actor is sent it, or none once their role no longer opens the table it shows,
// which is then not among those read.
// A row this version can't read, such as one from a page since removed, is not sent either.
function sentLastView(
  actor: Actor,
  tables: ReadonlyMap<string, Table>,
  today: string,
  { last, saved }: LastViewRow,
): [ViewPage, LastView] | undefined {
  const page = viewPageSchema.safeParse(last.page).data;
  const table = tables.get(last.tableName);
  const stored = viewDefinitionSchema.safeParse(last.definition).data;
  if (
    page === undefined ||
    table === undefined ||
    stored === undefined ||
    viewPageOf(table.name) !== page
  ) {
    return undefined;
  }
  const { choices, ...definition } = sentTo(
    actor,
    table,
    seenParts(actor, table, stored),
  );
  const mode = lastViewModeOf(page, last.mode);
  const day = dayFor(actor, table, stored.day, today);
  // The choices are dropped once the page no longer offers them.
  const choicesKept = viewChoicesOf(table.name).safeParse(choices).success;
  return [
    page,
    {
      table: table.name,
      definition: {
        ...definition,
        ...(choices === undefined || !choicesKept ? {} : { choices }),
        ...(day === undefined ? {} : { day }),
      },
      ...(last.savedViewId === null || !mayApply(actor, saved)
        ? {}
        : { view: last.savedViewId }),
      ...(mode === undefined ? {} : { mode }),
    },
  ];
}

// The actor's last view of each page their role opens, read once when they sign in.
export async function readLastViews(
  reader: Reader,
  actor: Actor,
): Promise<LastViews> {
  const rows = await reader
    .select({
      last: lastViews,
      saved: { scope: savedViews.scope, createdBy: savedViews.createdBy },
    })
    .from(lastViews)
    .leftJoin(savedViews, eq(savedViews.id, lastViews.savedViewId))
    .where(eq(lastViews.userId, actor.user.id));
  const tables = await readTables(
    reader,
    rows.flatMap(({ last }) => {
      const name = viewTableSchema.safeParse(last.tableName).data;
      return name !== undefined && opensTable(actor, name) ? [name] : [];
    }),
    actor.user.id,
  );
  const today = await readToday(reader);
  return Object.fromEntries(
    rows.flatMap((row) => {
      const sent = sentLastView(actor, tables, today, row);
      return sent === undefined ? [] : [sent];
    }),
  );
}

// Saves the view last shown, refusing one the actor's role couldn't save as a view, or a table or
// mode the page doesn't have. A saved view the actor may no longer see is not kept with it.
export async function saveLastView(
  database: Database,
  actor: Actor,
  page: ViewPage,
  request: LastViewRequest,
): Promise<void> {
  await requireOpens(database, actor, request.table);
  if (viewPageOf(request.table) !== page) throw new BadRequestError(otherPage);
  if (
    request.mode !== undefined &&
    lastViewModeOf(page, request.mode) === undefined
  ) {
    throw new BadRequestError(unknownMode);
  }
  const table = await readTable(database, request.table, actor.user.id);
  // What the table no longer has, such as a column removed since, drops out rather than being
  // refused, as the page shows the view without it.
  const definition = viewWith(request.definition, tableKeys(table));
  requireSeen(actor, table, definition);
  requireDaySeen(actor, table, definition, await readToday(database));
  const [saved] =
    request.view === undefined
      ? []
      : await database
          .select({ id: savedViews.id })
          .from(savedViews)
          .where(
            and(
              eq(savedViews.id, request.view),
              eq(savedViews.tableName, request.table),
              or(
                eq(savedViews.scope, "shared"),
                eq(savedViews.createdBy, actor.user.id),
              ),
            ),
          );
  const values = {
    tableName: request.table,
    definition: stored(definition),
    savedViewId: saved?.id ?? null,
    mode: request.mode ?? null,
  };
  await database
    .insert(lastViews)
    .values({ userId: actor.user.id, page, ...values })
    .onConflictDoUpdate({
      target: [lastViews.userId, lastViews.page],
      set: values,
    });
}
