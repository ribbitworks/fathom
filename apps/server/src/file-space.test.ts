// SPDX-License-Identifier: Apache-2.0

// Tests of the file-space command: the lines it prints, in whole megabytes, and the command run
// against a database of its own.

import { createDatabase, createPool, fields, files, users } from "@fathom/db";
import {
  type CommandSettings,
  commandSettings,
  runCommand,
  startTestDatabase,
  type TestDatabase,
} from "@fathom/test-utils";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileSpaceCommand, fileSpaceLines } from "./file-space.ts";

const megabyte = 1_048_576;

describe("the file-space report", () => {
  it("gives the room used and left, then each table and person, in whole megabytes", () => {
    expect(
      fileSpaceLines(
        {
          usedBytes: 3 * megabyte,
          byTable: [
            { table: "features", bytes: 1.4 * megabyte },
            { table: "private", bytes: 1.6 * megabyte },
            { table: null, bytes: 10 },
          ],
          byPerson: [{ name: "Fictional Planner", bytes: megabyte }],
        },
        5 * megabyte,
      ),
    ).toEqual([
      "Files use 3 MB of 5 MB, leaving 2 MB.",
      "",
      "By table:",
      "  Features: 1 MB",
      "  Private pages: 2 MB",
      "  Columns removed or drafted: 0 MB",
      "",
      "By person, leaving out private pages:",
      "  Fictional Planner: 1 MB",
    ]);
  });

  it("leaves no room, never less, once files take more than theirs", () => {
    expect(
      fileSpaceLines(
        { usedBytes: 6 * megabyte, byTable: [], byPerson: [] },
        5 * megabyte,
      )[0],
    ).toBe("Files use 6 MB of 5 MB, leaving 0 MB.");
  });
});

describe("the file-space command", () => {
  let database: TestDatabase;
  let settings: CommandSettings;

  beforeAll(async () => {
    database = await startTestDatabase();
    settings = commandSettings(database.app, "a fictional secret");
    const pool = createPool(database.app);
    try {
      const connection = createDatabase(pool);
      const userId = randomUUID();
      const fieldId = randomUUID();
      await connection.insert(users).values({
        id: userId,
        name: "Fictional Uploader",
        email: "uploader@example.test",
      });
      await connection.insert(fields).values({
        id: fieldId,
        tableName: "features",
        name: "Fictional Attachments",
        type: "files",
        visibility: "general",
        multiple: true,
      });
      await connection.insert(files).values({
        fieldId,
        name: "site-survey.pdf",
        type: "pdf",
        size: 2 * megabyte,
        uploadedBy: userId,
      });
    } finally {
      await pool.end();
    }
  });

  afterAll(async () => {
    settings.remove();
    await database.remove();
  });

  it("prints what uses the room, naming no file", async () => {
    const { status, printed } = await runCommand(() =>
      fileSpaceCommand({
        ...settings.environment,
        FATHOM_FILE_STORAGE_GB: "1",
      }),
    );
    expect(status).toBe(0);
    expect(printed).toEqual([
      [
        "Files use 2 MB of 1024 MB, leaving 1022 MB.",
        "",
        "By table:",
        "  Features: 2 MB",
        "",
        "By person, leaving out private pages:",
      ].join("\n"),
    ]);
  });

  it("reports a setting it can't read, and fails", async () => {
    const { status, errors } = await runCommand(() =>
      fileSpaceCommand({
        ...settings.environment,
        FATHOM_FILE_STORAGE_GB: "plenty",
      }),
    );
    expect(status).toBe(1);
    expect(errors).toEqual([expect.stringMatching(/^error: /u)]);
  });
});
