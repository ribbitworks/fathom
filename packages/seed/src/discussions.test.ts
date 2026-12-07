// SPDX-License-Identifier: Apache-2.0

// Tests for the seed's discussions: posted by the personas on records of the kinds seeded, once, one
// edited and one deleted, and removed with the seed data.

import { type Database, discussionReads, messages } from "@fathom/db";
import { createDataAccess } from "@fathom/server/data";
import { isNotNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { actorOf } from "./drafts.ts";
import { seedCommand } from "./seed.ts";
import {
  type SeedTestDatabase,
  startSeedTestDatabase,
  wholeSeedWork,
} from "./test-seed-command.ts";

let database: SeedTestDatabase;
let connection: Database;

beforeAll(async () => {
  database = await startSeedTestDatabase();
  ({ connection } = database);
});

afterAll(async () => {
  await database.remove();
});

const held = () =>
  connection
    .select({ kind: messages.subjectKind, id: messages.subjectId })
    .from(messages);

describe("the seed's discussions", () => {
  it(
    "are posted once on records of the kinds seeded, and removed with the seed data",
    wholeSeedWork,
    async () => {
      const { command } = database;
      await command.startClean();
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      // When the seed data is added
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      // Then each kind seeded has a discussion, said so
      const posted = await held();
      expect(new Set(posted.map(({ kind }) => kind))).toEqual(
        new Set([
          "feature",
          "project",
          "customer",
          "release",
          "schedule",
          "person",
          "hire",
        ]),
      );
      expect(log).toHaveBeenCalledWith(
        "Added discussions written by the personas",
      );
      // And one message is edited, and one deleted
      expect(
        await connection
          .select({ body: messages.body })
          .from(messages)
          .where(isNotNull(messages.editedAt)),
      ).toEqual([{ body: "I'll set the milestone for mid-May." }]);
      expect(
        await connection
          .select({ id: messages.id })
          .from(messages)
          .where(isNotNull(messages.deletedAt)),
      ).toHaveLength(1);
      // And a persona reading one is kept
      const reader = await actorOf(
        connection,
        "engineering.director@fathom.test",
      );
      const feature = posted.find(({ kind }) => kind === "feature");
      const subject = { kind: "feature" as const, id: String(feature?.id) };
      const page = await createDataAccess(connection).discussions.read(
        reader,
        subject,
        undefined,
      );
      await createDataAccess(connection).discussions.markRead(
        reader,
        subject,
        String(page.messages.at(-1)?.id),
      );
      // When it is added again, nothing more is posted
      log.mockClear();
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      expect(await held()).toHaveLength(posted.length);
      expect(log).not.toHaveBeenCalledWith(
        "Added discussions written by the personas",
      );
      // And removing the seed data removes the messages and how far each was read
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      expect(await held()).toEqual([]);
      expect(await connection.select().from(discussionReads)).toEqual([]);
    },
  );
});
