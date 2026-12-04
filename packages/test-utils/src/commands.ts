// SPDX-License-Identifier: Apache-2.0

// What the tests of Fathom's commands share: settings that reach a test database as the
// application's role, and running a command while keeping what it prints.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import type { ConnectionSettings } from "./postgres.ts";

export interface CommandSettings {
  // A folder of the tests' own, for files a test adds.
  folder: string;
  environment: Record<string, string>;
  // Removes the folder.
  remove(): void;
}

// The settings a command reads, with the database's password and sign-in's secret in files, as an
// installation holds them.
export function commandSettings(
  database: ConnectionSettings,
  secret: string,
): CommandSettings {
  const folder = mkdtempSync(join(tmpdir(), "fathom-command-"));
  writeFileSync(join(folder, "password"), database.password);
  writeFileSync(join(folder, "secret"), secret);
  return {
    folder,
    environment: {
      FATHOM_AUTH_SECRET_FILE: join(folder, "secret"),
      FATHOM_DB_HOST: database.host,
      FATHOM_DB_PORT: String(database.port),
      FATHOM_DB_NAME: database.database,
      FATHOM_DB_USER: database.user,
      FATHOM_DB_PASSWORD_FILE: join(folder, "password"),
    },
    remove: () => {
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

// Runs a command, returning its exit status and what it printed.
export async function runCommand(command: () => Promise<number>) {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const status = await command();
    return {
      status,
      printed: log.mock.calls.map((call) => String(call[0])),
      errors: error.mock.calls.map((call) => String(call[0])),
    };
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
}
