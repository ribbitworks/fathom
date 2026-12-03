// SPDX-License-Identifier: Apache-2.0

// Tests, against a real PostgreSQL server, how long a pool keeps an idle connection, and that one
// closed meanwhile is replaced without failing the next query.

import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { Socket } from "node:net";
import type { Pool } from "pg";
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from "vitest";
import { createPool } from "./client.ts";

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
});

afterAll(async () => {
  await database.remove();
});

const oneRow = async (pool: Pool) =>
  (await pool.query<{ one: number }>("select 1 as one")).rows;

const poolOf = (config = database.app): Pool => {
  const pool = createPool(config, () => undefined);
  onTestFinished(() => pool.end());
  return pool;
};

it("keeps an idle connection for minutes, then lets it go", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const pool = poolOf();
  await oneRow(pool);

  await vi.advanceTimersByTimeAsync(60_000);
  expect(pool.totalCount).toBe(1);

  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(pool.totalCount).toBe(0);
});

it("replaces a connection the database closed while idle", async () => {
  const pool = poolOf();
  const { rows } = await pool.query<{ pid: number }>(
    "select pg_backend_pid() as pid",
  );
  const closed = new Promise((resolve) => {
    pool.once("remove", resolve);
  });
  await database.superuserQuery(
    `select pg_terminate_backend(${String(rows[0]?.pid)})`,
  );
  await closed;

  expect(await oneRow(pool)).toEqual([{ one: 1 }]);
});

it("looks every few seconds for a connection lost without notice", async () => {
  const setKeepAlive = vi.spyOn(Socket.prototype, "setKeepAlive");
  onTestFinished(() => {
    setKeepAlive.mockRestore();
  });

  await oneRow(poolOf());

  expect(setKeepAlive).toHaveBeenCalledWith(true, 10_000);
});
