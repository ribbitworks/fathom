// SPDX-License-Identifier: Apache-2.0

// Creates the PostgreSQL connection pool and the Drizzle client that queries through it.

import type { Logger } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { DatabaseConfig } from "./config.ts";
import { describeError } from "./errors.ts";
import * as schema from "./schema.ts";

function logIdleConnectionError(error: Error): void {
  console.error(
    `error: an idle database connection failed: ${describeError(error)}`,
  );
}

// Pages are mostly opened now and then, and a new connection slows each one noticeably.
const idleTimeoutMillis = 10 * 60_000;

// Finds a connection lost without notice before a page uses it.
const keepAliveInitialDelayMillis = 10_000;

// The most connections the server holds at once, which reads it runs side by side are sized to.
export const poolSize = 10;

// An idle connection can fail, for example when the database restarts. Without a handler for that,
// the error would end the process.
export function createPool(
  config: DatabaseConfig,
  onIdleConnectionError: (error: Error) => void = logIdleConnectionError,
): Pool {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    max: poolSize,
    idleTimeoutMillis,
    keepAlive: true,
    keepAliveInitialDelayMillis,
  });
  pool.on("error", onIdleConnectionError);
  return pool;
}

// A logger, such as a test's counting the queries a read makes, sees every query.
export function createDatabase(pool: Pool, logger?: Logger) {
  return drizzle(pool, { schema, ...(logger === undefined ? {} : { logger }) });
}

export type Database = ReturnType<typeof createDatabase>;

// A database or transaction, where only reading is needed.
export type Reader = Pick<Database, "select">;

// A database, or a transaction, in which a transaction runs as a savepoint, so work that is all or
// nothing on its own can be part of a larger change.
export type Transactor = Pick<Database, "transaction" | "select">;
