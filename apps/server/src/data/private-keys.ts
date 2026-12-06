// SPDX-License-Identifier: Apache-2.0

// The random keys of private pages and rows: making one with its record, and finding what a key
// names for a link. Part of the data access layer.

import {
  type Database,
  privatePages,
  privateRows,
  randomKeys,
} from "@fathom/db";
import {
  type CodedRecordKey,
  type RandomKeyKind,
  type RecordLookup,
  recordKey,
} from "@fathom/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { mayRead, type PageRow, pageOut } from "./private-page-reads.ts";

// Gives a new page or row its key, which only the database makes.
export async function makeRandomKey(
  transaction: Transaction,
  kind: RandomKeyKind,
  recordId: string,
): Promise<void> {
  await transaction.execute(
    sql`SELECT "fathom"."random_key"(${kind}, ${recordId}::uuid)`,
  );
}

const nothing: RecordLookup = { result: "nothing" };

// What a page's or row's key opens, read in one query whatever the key names, so the answer and its
// time are the same for a key nobody made, a record removed, and one the reader may not read: the
// page check alone decides, and anything it refuses is nothing.
export async function findPrivateRecord(
  database: Database,
  actor: Actor,
  { kind, code }: CodedRecordKey,
): Promise<RecordLookup> {
  const [found] = await database
    .select({
      recordId: randomKeys.recordId,
      pageId: privatePages.id,
      userId: privatePages.userId,
    })
    .from(randomKeys)
    .leftJoin(
      privateRows,
      and(eq(randomKeys.kind, "row"), eq(privateRows.id, randomKeys.recordId)),
    )
    .leftJoin(
      privatePages,
      eq(
        privatePages.id,
        sql`coalesce(${privateRows.pageId}, ${randomKeys.recordId})`,
      ),
    )
    .where(and(eq(randomKeys.kind, kind), eq(randomKeys.code, code)));
  const pageId = found?.pageId ?? null;
  if (
    found === undefined ||
    pageId === null ||
    !mayRead(actor, { userId: String(found.userId) })
  ) {
    return nothing;
  }
  return { result: "found", kind, id: found.recordId, pageId };
}

// A page or row a key names, with the page it is on.
export interface PrivateRecord {
  kind: RandomKeyKind;
  code: string;
  id: string;
  page: PageRow;
}

// The pages and rows the keys name that the reader may read, found in one query, so a key nobody
// made, a record removed and one of another's page are all left out alike.
export async function findPrivateRecords(
  database: Database,
  actor: Actor,
  keys: readonly CodedRecordKey[],
): Promise<PrivateRecord[]> {
  if (keys.length === 0) return [];
  const found = await database
    .select({
      kind: randomKeys.kind,
      code: randomKeys.code,
      id: randomKeys.recordId,
      page: privatePages,
    })
    .from(randomKeys)
    .leftJoin(
      privateRows,
      and(eq(randomKeys.kind, "row"), eq(privateRows.id, randomKeys.recordId)),
    )
    .innerJoin(
      privatePages,
      eq(
        privatePages.id,
        sql`coalesce(${privateRows.pageId}, ${randomKeys.recordId})`,
      ),
    )
    .where(
      inArray(
        randomKeys.code,
        keys.map(({ code }) => code),
      ),
    );
  return found.flatMap(({ kind, code, id, page }) =>
    keys.some((key) => key.kind === kind && key.code === code) &&
    mayRead(actor, page)
      ? [{ kind: kind === "row" ? "row" : "page", code, id, page }]
      : [],
  );
}

// Each page's and row's name, by its key: a page by its own, and a row by its value in the
// column naming it, where that column is General, so naming it never reads anything the history
// would have to record.
export async function namePrivateRecords(
  database: Database,
  actor: Actor,
  records: readonly PrivateRecord[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const rowPages = new Map<string, PageRow>();
  for (const { kind, code, page } of records) {
    if (kind === "page") names.set(recordKey({ kind, code }), page.name);
    else rowPages.set(page.id, page);
  }
  if (rowPages.size === 0) return names;
  const asked = new Map(records.map((record) => [record.id, record]));
  await database.transaction(
    async (transaction) => {
      for (const found of rowPages.values()) {
        const { page } = await pageOut(transaction, actor, found);
        const naming = page.columns.find(({ id }) => id === page.firstFieldId);
        if (naming?.visibility !== "general") continue;
        for (const row of page.rows) {
          const record = asked.get(row.id);
          const name = row.texts[naming.id] ?? "";
          if (record !== undefined && name !== "") {
            names.set(recordKey(record), name);
          }
        }
      }
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return names;
}
