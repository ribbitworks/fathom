// SPDX-License-Identifier: Apache-2.0

// The links private pages have to records being removed.

import { and, asc, inArray, isNotNull } from "drizzle-orm";
import type { Database } from "./client.ts";
import { features, fieldValues, people } from "./schema.ts";

const linkedTables = {
  people: { table: people, linked: fieldValues.linkedPersonId },
  features: { table: features, linked: fieldValues.linkedFeatureId },
} as const;

// Removes private pages' links to the records given, in the transaction that removes them, since only
// a page's maker sees the links or could take them off. The records are locked first, so a link being
// saved meanwhile is either removed with them or refused, and never stops them being removed. Nothing
// is recorded or said of the links, as nobody else may know of a page.
export async function removePrivateLinks(
  transaction: Pick<Database, "select" | "delete">,
  tableName: keyof typeof linkedTables,
  removed: readonly string[],
): Promise<void> {
  if (removed.length === 0) return;
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const { table, linked } = linkedTables[tableName];
  await transaction
    .select({ id: table.id })
    .from(table)
    .where(inArray(table.id, [...removed]))
    .orderBy(asc(table.id))
    .for("update");
  await transaction
    .delete(fieldValues)
    .where(
      and(inArray(linked, [...removed]), isNotNull(fieldValues.privateRowId)),
    );
}
