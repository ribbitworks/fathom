// SPDX-License-Identifier: Apache-2.0

// What uses the room for files, in amounts only: by table, with private pages as one, and by person,
// leaving out private pages' files, which would show who keeps them. Part of the data access layer.

import { type Database, fields, files, users } from "@fathom/db";
import { and, asc, eq, isNull, ne, sql, sum } from "drizzle-orm";
import { usedFileBytes } from "./files.ts";
import { namedFiles } from "./named-files.ts";

export interface FileSpace {
  usedBytes: number;
  // Each table's files by its stored name, with null for columns removed or not yet approved.
  byTable: { table: string | null; bytes: number }[];
  byPerson: { name: string; bytes: number }[];
}

export async function readFileSpace(database: Database): Promise<FileSpace> {
  const bytes = sum(files.size).mapWith(Number);
  const byTable = await database
    .select({ table: fields.tableName, bytes })
    .from(files)
    .leftJoin(fields, eq(fields.id, files.fieldId))
    .where(isNull(files.deletedAt))
    .groupBy(fields.tableName)
    .orderBy(asc(fields.tableName));
  const byPerson = await database
    .select({ name: users.name, bytes })
    .from(files)
    .innerJoin(users, eq(users.id, files.uploadedBy))
    .innerJoin(fields, eq(fields.id, files.fieldId))
    .where(
      and(
        isNull(files.deletedAt),
        ne(fields.tableName, "private"),
        sql`${files.id} IN (${namedFiles})`,
      ),
    )
    .groupBy(users.id, users.name)
    .orderBy(asc(users.name));
  return { usedBytes: await usedFileBytes(database), byTable, byPerson };
}
