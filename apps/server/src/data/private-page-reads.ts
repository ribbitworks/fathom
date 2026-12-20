// SPDX-License-Identifier: Apache-2.0

// A person's own pages: the one check every read and change of a page goes through, and reading
// the actor's pages and one page with its columns and rows. Part of the data access layer.

import {
  type Database,
  privatePages,
  privateRows,
  randomKeys,
  type Reader,
} from "@fathom/db";
import {
  type ListedPrivatePage,
  makesPrivatePages,
  mayEditPrivatePage,
  mayReadPrivatePage,
  type PrivateColumn,
  type PrivatePage,
  type RandomKeyKind,
  recordsReads,
  noSuch,
} from "@fathom/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { type Actor, requirePermission } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import { readPageColumnOrder } from "./column-order.ts";
import { seesPrivateColumn, typeOf } from "./column-types.ts";
import type { Recorded } from "./draft-records.ts";
import { recordPersonalView } from "./history.ts";
import { readRecordsShown } from "./linked-people.ts";
import { shownValuesOf } from "./person-fields.ts";
import { readTimeZone } from "./settings.ts";
import { readToday } from "./today.ts";
import {
  type ColumnInfo,
  readPageColumns,
  readValues,
  recordedValues,
} from "./values.ts";

export type PageRow = typeof privatePages.$inferSelect;
export type RowRow = typeof privateRows.$inferSelect;

// The same answer as for a page nobody made, so a refusal never says that a page exists.
const noPage = noSuch("page");

const readerOf = (actor: Actor) => ({
  id: actor.user.id,
  permissions: actor.permissions,
});

export const mayRead = (actor: Actor, page: Pick<PageRow, "userId">) =>
  mayReadPrivatePage(readerOf(actor), page);

const mayEdit = (actor: Actor, page: Pick<PageRow, "userId">) =>
  mayEditPrivatePage(readerOf(actor), page);

// The pages the actor may read, in their order under Mine. Only a role that may make pages has a
// Mine to list.
export async function listPages(
  database: Database,
  actor: Actor,
): Promise<ListedPrivatePage[]> {
  requirePermission(actor, makesPrivatePages);
  const pages = await database
    .select()
    .from(privatePages)
    .where(eq(privatePages.userId, actor.user.id))
    .orderBy(asc(privatePages.position), asc(privatePages.id));
  return pages
    .filter((page) => mayRead(actor, page))
    .map(({ id, name, position }) => ({ id, name, position }));
}

export async function pageRow(
  reader: Reader,
  id: string,
  lock: boolean,
): Promise<PageRow | undefined> {
  const query = reader
    .select()
    .from(privatePages)
    .where(eq(privatePages.id, id));
  const [page] = await (lock ? query.for("update") : query);
  return page;
}

// The page, once the actor may read it, and change it if asked, locked for the change; for anyone
// else it is not there.
export async function checkedPage(
  reader: Reader,
  actor: Actor,
  id: string,
  edits: boolean,
): Promise<PageRow> {
  const page = await pageRow(reader, id, edits);
  if (
    page === undefined ||
    !mayRead(actor, page) ||
    (edits && !mayEdit(actor, page))
  ) {
    throw new NotFoundError(noPage);
  }
  return page;
}

// The columns of a page the actor sees, in the page's order.
export async function seenColumns(
  reader: Reader,
  actor: Actor,
  pageId: string,
): Promise<ColumnInfo[]> {
  const seen = (await readPageColumns(reader, pageId)).filter((column) =>
    seesPrivateColumn(actor, column),
  );
  const order = await readPageColumnOrder(
    reader,
    pageId,
    seen.map(({ id }) => id),
  );
  // The order names only the columns given.
  return order.map(
    (id) => seen.find((column) => column.id === id) as ColumnInfo,
  );
}

const columnOut = (column: ColumnInfo): PrivateColumn => {
  const {
    type,
    listId,
    visibility,
    linkedTable,
    multiple,
    unit,
    calculation,
    lookupVia,
    lookupShows,
  } = typeOf(column).settings({ ...column });
  return {
    id: column.id,
    name: column.name,
    type,
    listId,
    visibility,
    linkedTable,
    multiple,
    unit,
    calculation,
    lookupVia,
    lookupShows,
  };
};

// Each row's values in the columns given, by row, as recorded.
export async function rowValues(
  reader: Reader,
  rowIds: readonly string[],
  columns: readonly ColumnInfo[],
): Promise<Map<string, Recorded>> {
  const values = await readValues(
    reader,
    rowIds,
    columns.map(({ id }) => id),
    "private-row",
  );
  return new Map(
    rowIds.map((id) => [id, recordedValues(values.get(id) ?? new Map())]),
  );
}

export async function pageRows(reader: Reader, pageId: string) {
  return reader
    .select()
    .from(privateRows)
    .where(eq(privateRows.pageId, pageId))
    .orderBy(asc(privateRows.position), asc(privateRows.id));
}

// The keys of the records given, of one kind, by record.
export async function readRandomKeys(
  reader: Reader,
  kind: RandomKeyKind,
  recordIds: readonly string[],
): Promise<Map<string, string>> {
  const found = await reader
    .select({ recordId: randomKeys.recordId, code: randomKeys.code })
    .from(randomKeys)
    .where(
      and(
        eq(randomKeys.kind, kind),
        inArray(randomKeys.recordId, [...recordIds]),
      ),
    );
  return new Map(found.map(({ recordId, code }) => [recordId, code]));
}

// A page as the actor sees it, and whether it showed them a column beyond General.
export interface PageOut {
  page: PrivatePage;
  sensitive: boolean;
}

export async function pageOut(
  reader: Reader,
  actor: Actor,
  page: PageRow,
): Promise<PageOut> {
  const columns = await seenColumns(reader, actor, page.id);
  const rows = await pageRows(reader, page.id);
  const { live: values } = await readRecordsShown(
    reader,
    actor,
    {
      live: await rowValues(
        reader,
        rows.map(({ id }) => id),
        columns,
      ),
      drafts: new Map(),
    },
    "people",
    await readToday(reader),
  );
  const pageKeys = await readRandomKeys(reader, "page", [page.id]);
  const rowKeys = await readRandomKeys(
    reader,
    "row",
    rows.map(({ id }) => id),
  );
  return {
    page: {
      id: page.id,
      name: page.name,
      position: page.position,
      // Rows are named by a column the reader is shown, or by none.
      key: pageKeys.get(page.id) ?? null,
      firstFieldId: columns.some(({ id }) => id === page.firstFieldId)
        ? page.firstFieldId
        : null,
      columns: columns.map(columnOut),
      rows: rows.map(({ id }) => ({
        id,
        key: rowKeys.get(id) ?? null,
        // Every row read has its values, if none.
        ...shownValuesOf(values.get(id) as Recorded, () => true),
      })),
    },
    sensitive: columns.some(({ tier }) => recordsReads(tier)),
  };
}

// A page as the actor is answered with it, read or just saved: seeing a column beyond General is
// recorded in the access history, once a day.
export async function answeredPage(
  database: Database,
  actor: Actor,
  { page, sensitive }: PageOut,
): Promise<PrivatePage> {
  if (sensitive) {
    await recordPersonalView(
      database,
      actor.user.id,
      await readTimeZone(database),
    );
  }
  return page;
}

// A page as the actor sees it, read as of one moment, so a change saved meanwhile is seen whole or
// not at all.
export async function readPage(
  database: Database,
  actor: Actor,
  id: string,
): Promise<PrivatePage> {
  return answeredPage(
    database,
    actor,
    await database.transaction(
      async (transaction) =>
        pageOut(
          transaction,
          actor,
          await checkedPage(transaction, actor, id, false),
        ),
      { isolationLevel: "repeatable read", accessMode: "read only" },
    ),
  );
}
