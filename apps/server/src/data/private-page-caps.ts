// SPDX-License-Identifier: Apache-2.0

// Refusing a change that leaves a person more pages, or a page more columns or rows, than their
// caps. Part of the data access layer.

import { fields, privatePages, privateRows } from "@fathom/db";
import { pastPrivatePageCaps } from "@fathom/shared";
import { count, eq, inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import type { Transaction } from "./changes.ts";

// What a change added to: the maker's pages, and the pages it added columns or rows to.
export interface Added {
  pages?: boolean;
  columnsOn?: readonly string[];
  rowsOn?: readonly string[];
}

// The most of the records held on any of the pages given.
async function mostOnAPage(
  transaction: Transaction,
  held: typeof fields | typeof privateRows,
  pageIds: readonly string[],
): Promise<number> {
  if (pageIds.length === 0) return 0;
  const counted = await transaction
    .select({ held: count() })
    .from(held)
    .where(inArray(held.pageId, [...pageIds]))
    .groupBy(held.pageId);
  return Math.max(0, ...counted.map((page) => page.held));
}

// Called once the change's records are in, within its transaction, so they are counted, and with
// the pages, or the maker's page order, locked, so two changes at once can't each pass alone. Only
// the caps the change added to are checked, so one already past, as saved before it was, holds up
// nothing else.
export async function refusePastCaps(
  transaction: Transaction,
  actor: Actor,
  { pages = false, columnsOn = [], rowsOn = [] }: Added,
): Promise<void> {
  const refusal = pastPrivatePageCaps({
    ...(pages
      ? {
          pages: await transaction.$count(
            privatePages,
            eq(privatePages.userId, actor.user.id),
          ),
        }
      : {}),
    columns: await mostOnAPage(transaction, fields, columnsOn),
    rows: await mostOnAPage(transaction, privateRows, rowsOn),
  });
  if (refusal !== undefined) throw new ConflictError(refusal);
}
