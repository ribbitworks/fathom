// SPDX-License-Identifier: Apache-2.0

// Tests of removing private pages' links to records being removed, against a real PostgreSQL server.

import { randomUUID } from "node:crypto";
import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, createPool, type Database } from "./client.ts";
import { removePrivateLinks } from "./private-links.ts";
import {
  fields,
  fieldValues,
  people,
  privatePages,
  privateRows,
  users,
} from "./schema.ts";

let database: TestDatabase;
let pool: ReturnType<typeof createPool>;
let connection: Database;

beforeAll(async () => {
  database = await startTestDatabase();
  pool = createPool(database.app, () => undefined);
  connection = createDatabase(pool);
});

afterAll(async () => {
  await pool.end();
  await database.remove();
});

async function addPerson(): Promise<string> {
  const id = randomUUID();
  await connection.insert(people).values({
    id,
    preferredName: "Fictional Person",
    employeeId: `E-${id}`,
    positionId: sql`(SELECT i.id FROM list_items i JOIN lists l ON l.id = i.list_id WHERE l.built_in = 'positions' LIMIT 1)`,
  });
  return id;
}

describe("private pages' links to records being removed", () => {
  it("are removed, and no other link is", async () => {
    // Given a private row and a person, each linked to another person
    const linked = await addPerson();
    const linking = await addPerson();
    const pageId = randomUUID();
    const rowId = randomUUID();
    const column = randomUUID();
    const onPeople = randomUUID();
    const record = {
      type: "record",
      visibility: "general",
      linkedTable: "people",
    };
    await connection.insert(users).values({
      id: "fictional-maker",
      name: "Fictional Maker",
      email: "maker@example.test",
    });
    await connection.transaction(async (transaction) => {
      await transaction.insert(privatePages).values({
        id: pageId,
        userId: "fictional-maker",
        name: "Fictional Page",
        position: 0,
        firstFieldId: column,
      });
      await transaction.insert(fields).values([
        {
          ...record,
          id: column,
          tableName: "private",
          pageId,
          name: "Mentor",
        },
        { ...record, id: onPeople, tableName: "people", name: "Sponsor" },
      ]);
      await transaction
        .insert(privateRows)
        .values({ id: rowId, pageId, position: 0 });
      await transaction.insert(fieldValues).values([
        { fieldId: column, privateRowId: rowId, linkedPersonId: linked },
        { fieldId: onPeople, personId: linking, linkedPersonId: linked },
      ]);
    });

    // When nothing is removed, and then the person linked to is
    await removePrivateLinks(connection, "people", []);
    expect(await connection.$count(fieldValues)).toBe(2);
    await connection.transaction((transaction) =>
      removePrivateLinks(transaction, "people", [linked]),
    );

    // Then only the private link is gone
    expect(
      await connection
        .select({ fieldId: fieldValues.fieldId })
        .from(fieldValues),
    ).toEqual([{ fieldId: onPeople }]);
  });
});
