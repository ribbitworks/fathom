// SPDX-License-Identifier: Apache-2.0

// What the commands run beside the server share: a connection to Fathom's database for one piece of
// work, and an exit code.

import {
  createDatabase,
  createPool,
  type Database,
  describeError,
  loadDatabaseConfig,
} from "@fathom/db";

// Runs a command against Fathom's database, and returns a failing exit code after reporting what
// went wrong.
export async function runDatabaseCommand(
  environment: NodeJS.ProcessEnv,
  work: (database: Database) => Promise<void>,
): Promise<number> {
  let pool: ReturnType<typeof createPool> | undefined;
  try {
    pool = createPool(loadDatabaseConfig(environment));
    await work(createDatabase(pool));
    return 0;
  } catch (error) {
    console.error(`error: ${describeError(error)}`);
    return 1;
  } finally {
    await pool?.end();
  }
}
