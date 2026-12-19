// SPDX-License-Identifier: Apache-2.0

// Tests of locks on names, against a real PostgreSQL server: who else may take one while it's held,
// and that it's freed when its transaction ends.

import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, createPool, type Database } from "./client.ts";
import { lockNamed } from "./locks.ts";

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

// Whether another transaction could take the lock on the name now, alone or shared, without waiting.
async function free(name: string, mode: "alone" | "shared" = "alone") {
  const tryLock =
    mode === "shared"
      ? sql`SELECT pg_try_advisory_xact_lock_shared(hashtextextended(${`fathom.${name}`}, 0)) AS taken`
      : sql`SELECT pg_try_advisory_xact_lock(hashtextextended(${`fathom.${name}`}, 0)) AS taken`;
  return connection.transaction(async (transaction) => {
    const { rows } = await transaction.execute<{ taken: boolean }>(tryLock);
    return rows[0]?.taken;
  });
}

// Holds the lock on the name in a transaction while the check runs, then ends the transaction.
async function holding<T>(
  name: string,
  mode: "alone" | "shared",
  check: () => Promise<T>,
): Promise<T> {
  return connection.transaction(async (transaction) => {
    await lockNamed(transaction, name, mode);
    return check();
  });
}

describe("a lock on a name", () => {
  it("held alone, keeps out every other taker of that name only", async () => {
    const seen = await holding("drafts", "alone", async () => ({
      alone: await free("drafts"),
      shared: await free("drafts", "shared"),
      other: await free("data-classes"),
    }));

    expect(seen).toEqual({ alone: false, shared: false, other: true });
  });

  it("held shared, lets others share it but none hold it alone", async () => {
    const seen = await holding("hire-discussion:one", "shared", async () => ({
      alone: await free("hire-discussion:one"),
      shared: await free("hire-discussion:one", "shared"),
    }));

    expect(seen).toEqual({ alone: false, shared: true });
  });

  it("is freed when its transaction ends", async () => {
    await holding("administrators", "alone", () => Promise.resolve());

    expect(await free("administrators")).toBe(true);
  });
});
