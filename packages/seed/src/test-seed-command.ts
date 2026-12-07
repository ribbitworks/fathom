// SPDX-License-Identifier: Apache-2.0

// Helpers for the seeding tests, used only by them: the seed command's settings against a test
// database, with fictional secrets and a clean start; a test database of a test's own; and the
// organization they seed, with a table's row count.

import {
  createDatabase,
  createPool,
  type Database,
  type fields,
  type lists,
  type people,
  type Reader,
  type reportingLines,
  type teams,
} from "@fathom/db";
import { fictionalOrganization } from "@fathom/fixtures";
import { count } from "drizzle-orm";
import {
  commandSettings,
  runCommand,
  startTestDatabase,
  type TestDatabase,
} from "@fathom/test-utils";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import { seedCommand } from "./seed.ts";

// A session secret and an account password used only by tests.
const sessionSecret = "fictional-session-secret-for-tests-only-0123456789";
const accountPassword = "fictional-seed-password";

export interface TestSeedCommand {
  // A folder of the tests' own, for files a test adds.
  folder: string;
  environment(): Record<string, string>;
  // Removes the seed data, saying nothing; the personas' accounts are added first, since removing
  // the data needs them, and are left deactivated.
  startClean(): Promise<void>;
  remove(): void;
}

export function testSeedCommand(database: TestDatabase): TestSeedCommand {
  const settings = commandSettings(database.app, sessionSecret);
  const { folder } = settings;
  writeFileSync(join(folder, "accounts"), `${accountPassword}\n`);
  const environment = () => ({
    ...settings.environment,
    FATHOM_PUBLIC_URL: "https://fathom.example.test",
    FATHOM_SEED_PASSWORD_FILE: join(folder, "accounts"),
  });
  return {
    folder,
    environment,
    async startClean() {
      for (const args of [["accounts"], ["unseed"]]) {
        const { status } = await runCommand(() =>
          seedCommand(args, environment()),
        );
        expect(status).toBe(0);
      }
    },
    remove: () => {
      settings.remove();
    },
  };
}

// A test that seeds twice, or seeds and then removes the seed data, does a few times the work of the
// others, so under the load of other checks beside it, it gets twice as long.
export const wholeSeedWork = { timeout: 120_000 };

export interface SeedTestDatabase {
  connection: Database;
  command: TestSeedCommand;
  remove(): Promise<void>;
}

export async function startSeedTestDatabase(): Promise<SeedTestDatabase> {
  const database = await startTestDatabase();
  const pool = createPool(database.app, () => undefined);
  const command = testSeedCommand(database);
  return {
    connection: createDatabase(pool),
    command,
    // Dropped first, which ends every connection to it, so work still going on from a test that ran
    // out of time stops there rather than holding the pool open.
    async remove() {
      await database.remove();
      await pool.end();
      command.remove();
    },
  };
}

// The fictional organization the seeding tests seed.
export const organization = fictionalOrganization({ size: 20 });

// How many rows a table holds.
export async function totalOf(
  reader: Reader,
  table:
    | typeof people
    | typeof lists
    | typeof fields
    | typeof reportingLines
    | typeof teams,
) {
  const [row] = await reader.select({ total: count() }).from(table);
  return row?.total;
}
