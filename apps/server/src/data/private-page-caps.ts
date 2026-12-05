// SPDX-License-Identifier: Apache-2.0

// Refusing a change that leaves a person more pages, or a page more columns or rows, than their
// caps. Part of the data access layer.

import { fields, privatePages, privateRows } from "@fathom/db";
import { pastPrivatePageCaps } from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import type { Transaction } from "./changes.ts";

// Called once the change's records are in, within its transaction, so they are counted, and with
// the pages, or the maker's page order, locked, so two changes at once can't each pass alone.
export async function refusePastCaps(
  transaction: Transaction,
  actor: Actor,
  pageIds: readonly string[],
): Promise<void> {
  const mostOnAPage = async (
    counted: (pageId: string) => Promise<number>,
  ): Promise<number> => {
    let most = 0;
    for (const pageId of pageIds) most = Math.max(most, await counted(pageId));
    return most;
  };
  const refusal = pastPrivatePageCaps({
    pages: await transaction.$count(
      privatePages,
      eq(privatePages.userId, actor.user.id),
    ),
    columns: await mostOnAPage((pageId) =>
      transaction.$count(fields, eq(fields.pageId, pageId)),
    ),
    rows: await mostOnAPage((pageId) =>
      transaction.$count(privateRows, eq(privateRows.pageId, pageId)),
    ),
  });
  if (refusal !== undefined) throw new ConflictError(refusal);
}
