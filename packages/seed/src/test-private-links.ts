// SPDX-License-Identifier: Apache-2.0

// Helpers for the seeding tests, used only by them: a private page made by hand whose row links to
// seeded records, and the links its row still holds.

import {
  type Database,
  fields,
  fieldValues,
  type LinkableTable,
  linkedTableRows,
  privatePages,
  privateRows,
  users,
} from "@fathom/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

// A private page, of an account made for it, whose one row links to each record given, through a
// Record column of its table.
export async function privateRowLinking(
  connection: Database,
  links: readonly { table: LinkableTable; id: string }[],
): Promise<{ rowId: string; remove: () => Promise<void> }> {
  const userId = randomUUID();
  const pageId = randomUUID();
  const rowId = randomUUID();
  const numberColumn = randomUUID();
  const columns = links.map(() => randomUUID());
  // The page and its first column name each other, checked once both are in.
  await connection.transaction(async (transaction) => {
    await transaction.insert(users).values({
      id: userId,
      name: "Fictional Page Maker",
      email: `${userId}@example.test`,
      emailVerified: false,
    });
    await transaction.insert(privatePages).values({
      id: pageId,
      userId,
      name: "Fictional Page",
      position: 0,
      firstFieldId: numberColumn,
    });
    await transaction.insert(fields).values([
      {
        id: numberColumn,
        tableName: "private",
        pageId,
        name: "Number",
        type: "number",
        visibility: "general",
        required: true,
      },
      ...links.map(({ table }, index) => ({
        id: String(columns.at(index)),
        tableName: "private",
        pageId,
        name: `Link ${String(index)}`,
        type: "record",
        visibility: "general",
        linkedTable: table,
      })),
    ]);
    await transaction
      .insert(privateRows)
      .values({ id: rowId, pageId, position: 0 });
    await transaction.insert(fieldValues).values([
      { fieldId: numberColumn, privateRowId: rowId, number: 1 },
      ...links.map(({ table, id }, index) => ({
        fieldId: String(columns.at(index)),
        privateRowId: rowId,
        // The table is one of the fixed linked tables.
        // eslint-disable-next-line security/detect-object-injection
        [linkedTableRows[table].linked]: id,
      })),
    ]);
  });
  return {
    rowId,
    remove: async () => {
      await connection.delete(privatePages).where(eq(privatePages.id, pageId));
      await connection.delete(users).where(eq(users.id, userId));
    },
  };
}

// How many values a private page's row still holds, its own number included.
export const valuesOfRow = async (connection: Database, rowId: string) =>
  (
    await connection
      .select({ id: fieldValues.id })
      .from(fieldValues)
      .where(eq(fieldValues.privateRowId, rowId))
  ).length;
