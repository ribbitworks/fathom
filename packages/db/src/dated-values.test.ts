// SPDX-License-Identifier: Apache-2.0

// Tests of a person's dated values: one value for each detail and day, of its own kind, the columns
// that may keep them, and what removing a person or choice does, against a real PostgreSQL server.

import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { databaseCodes } from "./errors.ts";
import { linkableTables } from "./schema.ts";
import {
  addPosition,
  aPosition,
  errorCodeOf,
  firstId,
  withClient,
} from "./test-clients.ts";

const { uniqueViolation, checkViolation, restrictViolation } = databaseCodes;

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
  await withClient(database.app, addPosition);
});

afterAll(async () => {
  await database.remove();
});

let added = 0;

const addPerson = (client: Client) => {
  added += 1;
  return firstId(
    client,
    "INSERT INTO people (preferred_name, employee_id) VALUES ($1, $2) RETURNING id",
    [`Fictional Dated ${String(added)}`, `DV-${String(added)}`],
  );
};

const position = (client: Client, personId: string, fromDate: string | null) =>
  client.query(
    `INSERT INTO dated_values (person_id, built_in, from_date, choice_id) VALUES ($1, 'positionId', $2, ${aPosition})`,
    [personId, fromDate],
  );

const managerFlag = (
  client: Client,
  personId: string,
  fromDate: string | null,
  flag: boolean | null,
) =>
  client.query(
    "INSERT INTO dated_values (person_id, built_in, from_date, flag) VALUES ($1, 'isManager', $2, $3)",
    [personId, fromDate, flag],
  );

const rowsOf = async (client: Client, personId: string) =>
  (
    await client.query<{ rows: number }>(
      "SELECT count(*)::int AS rows FROM dated_values WHERE person_id = $1",
      [personId],
    )
  ).rows[0]?.rows;

describe("a person's dated values", () => {
  it("hold one value for each column and day, the first from the start", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      await position(client, personId, null);
      await position(client, personId, "2027-03-01");
      expect(await errorCodeOf(position(client, personId, null))).toBe(
        uniqueViolation,
      );
      expect(await errorCodeOf(position(client, personId, "2027-03-01"))).toBe(
        uniqueViolation,
      );
      // Not even another position, which a person holds only one of.
      await client.query(
        "INSERT INTO list_items (list_id, label) SELECT id, 'Fictional Other Position' FROM lists WHERE built_in = 'positions'",
      );
      expect(
        await errorCodeOf(
          client.query(
            "INSERT INTO dated_values (person_id, built_in, from_date, choice_id) VALUES ($1, 'positionId', '2027-03-01', (SELECT id FROM list_items WHERE label = 'Fictional Other Position'))",
            [personId],
          ),
        ),
      ).toBe(uniqueViolation);
    });
  });

  it("keep a box unticked from a day, but never a built-in detail with no value", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      await managerFlag(client, personId, null, true);
      await managerFlag(client, personId, "2027-01-01", false);
      expect(await rowsOf(client, personId)).toBe(2);
      expect(
        await errorCodeOf(managerFlag(client, personId, "2027-06-01", null)),
      ).toBe(checkViolation);
      expect(
        await errorCodeOf(
          client.query(
            "INSERT INTO dated_values (person_id, built_in, from_date) VALUES ($1, 'positionId', '2027-06-01')",
            [personId],
          ),
        ),
      ).toBe(checkViolation);
    });
  });

  it("belong to exactly one column, built in or added, and hold one kind of value", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      expect(
        await errorCodeOf(
          client.query(
            "INSERT INTO dated_values (person_id, built_in) VALUES ($1, 'preferredName')",
            [personId],
          ),
        ),
      ).toBe(checkViolation);
      expect(
        await errorCodeOf(
          client.query("INSERT INTO dated_values (person_id) VALUES ($1)", [
            personId,
          ]),
        ),
      ).toBe(checkViolation);
      expect(
        await errorCodeOf(
          client.query(
            `INSERT INTO dated_values (person_id, built_in, choice_id, flag) VALUES ($1, 'positionId', ${aPosition}, true)`,
            [personId],
          ),
        ),
      ).toBe(checkViolation);
    });
  });

  it("are kept for a column only on People, and only of a type that may change over time", async () => {
    await withClient(database.app, async (client) => {
      const add = (table: string, type: string) =>
        client.query(
          "INSERT INTO fields (table_name, name, type, visibility, dated) VALUES ($1, $2, $3, 'general', true)",
          [table, `Fictional Dated Column ${table} ${type}`, type],
        );
      await add("people", "text");
      expect(await errorCodeOf(add("features", "text"))).toBe(checkViolation);
      expect(await errorCodeOf(add("people", "note"))).toBe(checkViolation);
    });
  });

  it("go with their person, and keep a choice they hold from being removed", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      await position(client, personId, null);
      expect(
        await errorCodeOf(
          client.query(`DELETE FROM list_items WHERE id = ${aPosition}`),
        ),
      ).toBe(restrictViolation);
      await client.query("DELETE FROM people WHERE id = $1", [personId]);
      expect(await rowsOf(client, personId)).toBe(0);
    });
  });

  // The migration makes these keys deferred by hand, as it does a column value's.
  it("check each linked record when the change is saved", async () => {
    await withClient(database.migrator, async (client) => {
      const keys = await client.query<{ deferred: boolean }>(
        `SELECT c.condeferrable AND c.condeferred AS deferred
         FROM pg_constraint c
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
         WHERE c.contype = 'f' AND c.conrelid = 'fathom.dated_values'::regclass AND a.attname LIKE 'linked\\_%'`,
      );
      expect(keys.rows.map(({ deferred }) => deferred)).toEqual(
        Array.from({ length: linkableTables.length }, () => true),
      );
    });
  });
});
