// SPDX-License-Identifier: Apache-2.0

// Tests of the files tables against a real PostgreSQL server, as the application's role: each check
// refuses a bad file, piece or value, a Files column takes several values of a class and no list,
// and a file a value names can't be deleted.

import type { Client } from "pg";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { errorCodeOf, firstId, withClient } from "./test-clients.ts";

const checkViolation = "23514";
const restrictViolation = "23001";

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
});

afterAll(async () => {
  await database.remove();
});

const asApp = <T>(action: (client: Client) => Promise<T>) =>
  withClient(database.app, action);

async function addUser(client: Client): Promise<string> {
  const id = randomUUID();
  await client.query(
    "INSERT INTO users (id, name, email) VALUES ($1, 'Fictional Uploader', $2)",
    [id, `${id}@fathom.test`],
  );
  return id;
}

// A file's row, with whatever the test overrides.
const addFile = async (
  client: Client,
  overrides: { name?: string; type?: string; size?: number } = {},
) => {
  const { name = "site-survey.pdf", type = "pdf", size = 4 } = overrides;
  return firstId(
    client,
    "INSERT INTO files (field_id, name, type, size, uploaded_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [randomUUID(), name, type, size, await addUser(client)],
  );
};

const addFilesColumn = (
  client: Client,
  settings: {
    multiple?: boolean;
    visibility?: string | null;
    list?: boolean;
  } = {},
) => {
  const { multiple = true, visibility = "general", list = false } = settings;
  return firstId(
    client,
    "INSERT INTO fields (table_name, name, type, visibility, multiple, list_id) VALUES ('features', $1, 'files', $2, $3, CASE WHEN $4 THEN (SELECT id FROM lists WHERE built_in = 'feature-statuses') END) RETURNING id",
    [`Fictional Attachments ${randomUUID()}`, visibility, multiple, list],
  );
};

const addFeature = (client: Client) =>
  firstId(
    client,
    "INSERT INTO features (name, status_id) SELECT $1, id FROM list_items WHERE list_id = (SELECT id FROM lists WHERE built_in = 'feature-statuses') LIMIT 1 RETURNING id",
    [`Fictional Feature ${randomUUID()}`],
  );

const refusedWith = async (code: string, action: () => Promise<unknown>) => {
  expect(await errorCodeOf(action())).toBe(code);
};

describe("a file's row", () => {
  it("keeps a file of an allowed type, size and name", async () => {
    await asApp(async (client) => {
      expect(await addFile(client)).toBeTruthy();
    });
  });

  it.each([
    ["a type not allowed", { type: "exe" }],
    ["no bytes", { size: 0 }],
    ["over 10 MB", { size: 10_485_761 }],
    ["an empty name", { name: "" }],
    ["a name over 200 characters", { name: `${"n".repeat(197)}.pdf` }],
  ])("refuses %s", async (_case, overrides) => {
    await asApp(async (client) => {
      await refusedWith(checkViolation, () => addFile(client, overrides));
    });
  });

  it("keeps a file of exactly 10 MB, with a name of 200 characters", async () => {
    await asApp(async (client) => {
      expect(
        await addFile(client, {
          size: 10_485_760,
          name: `${"n".repeat(196)}.pdf`,
        }),
      ).toBeTruthy();
    });
  });
});

describe("a file's pieces", () => {
  const addPart = (
    client: Client,
    fileId: string,
    part: number,
    size: number,
  ) =>
    client.query(
      "INSERT INTO file_parts (file_id, part, bytes) VALUES ($1, $2, $3)",
      [fileId, part, Buffer.alloc(size, 1)],
    );

  it("keeps a piece of 256 KB, and refuses one larger, empty or numbered below 0", async () => {
    await asApp(async (client) => {
      const fileId = await addFile(client);
      await addPart(client, fileId, 0, 262_144);
      await refusedWith(checkViolation, () =>
        addPart(client, fileId, 1, 262_145),
      );
      await refusedWith(checkViolation, () => addPart(client, fileId, 2, 0));
      await refusedWith(checkViolation, () => addPart(client, fileId, -1, 1));
    });
  });

  // Drizzle can't say so, so the migration sets it by hand.
  it("is kept uncompressed", async () => {
    await asApp(async (client) => {
      const { rows } = await client.query<{ storage: string }>(
        "SELECT attstorage AS storage FROM pg_attribute WHERE attrelid = 'fathom.file_parts'::regclass AND attname = 'bytes'",
      );
      expect(rows).toEqual([{ storage: "e" }]);
    });
  });

  it("goes with its file", async () => {
    await asApp(async (client) => {
      const fileId = await addFile(client);
      await addPart(client, fileId, 0, 4);
      await client.query("DELETE FROM files WHERE id = $1", [fileId]);
      const { rows } = await client.query(
        "SELECT 1 FROM file_parts WHERE file_id = $1",
        [fileId],
      );
      expect(rows).toEqual([]);
    });
  });
});

describe("a Files column", () => {
  it("takes several values of a class, and no list", async () => {
    await asApp(async (client) => {
      expect(await addFilesColumn(client)).toBeTruthy();
      await refusedWith(checkViolation, () =>
        addFilesColumn(client, { multiple: false }),
      );
      await refusedWith(checkViolation, () =>
        addFilesColumn(client, { visibility: null }),
      );
      await refusedWith(checkViolation, () =>
        addFilesColumn(client, { visibility: null, list: true }),
      );
      await refusedWith(checkViolation, () =>
        addFilesColumn(client, { list: true }),
      );
    });
  });

  it("names its files in values, which a file can't be deleted under, and holds nothing else beside one", async () => {
    await asApp(async (client) => {
      const fieldId = await addFilesColumn(client);
      const featureId = await addFeature(client);
      const fileId = await addFile(client);
      await client.query(
        "INSERT INTO field_values (field_id, feature_id, file_id) VALUES ($1, $2, $3)",
        [fieldId, featureId, fileId],
      );
      await refusedWith(restrictViolation, () =>
        client.query("DELETE FROM files WHERE id = $1", [fileId]),
      );
      await refusedWith(checkViolation, () =>
        client.query(
          "INSERT INTO field_values (field_id, feature_id, file_id, number) VALUES ($1, $2, $3, 1)",
          [fieldId, featureId, fileId],
        ),
      );
    });
  });
});
