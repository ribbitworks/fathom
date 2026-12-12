// SPDX-License-Identifier: Apache-2.0

// Tests for the seed's private page, against a migrated PostgreSQL server: made once, with its
// calculated columns working out from its own Date column, and removed with the seed data.

import { type Database, privatePages } from "@fathom/db";
import { createDataAccess } from "@fathom/server/data";
import { addDays, dayIn } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { actorOf } from "./drafts.ts";
import {
  seededFollowUps,
  seededPageName,
  seedPrivatePages,
} from "./private-pages.ts";
import { seedCommand } from "./seed.ts";
import {
  organization,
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

const pageNames = async () =>
  (await connection.select({ name: privatePages.name }).from(privatePages)).map(
    ({ name }) => name,
  );

describe("the seed's private page", () => {
  it(
    "is made once, its calculated columns working out from its own Date column, and removed with the seed data",
    wholeSeedWork,
    async () => {
      const { command } = database;
      await command.startClean();
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

      // When the seed data is added, then again
      expect(await seedCommand(["seed"], command.environment())).toBe(0);

      // Then the Engineering Manager has the page, said so, and it isn't made again
      const actor = await actorOf(
        connection,
        "engineering.manager@fathom.test",
      );
      const pages = createDataAccess(connection).privatePages;
      const [listed] = await pages.list(actor);
      expect(listed?.name).toBe(seededPageName);
      const page = await pages.read(actor, String(listed?.id));
      const [, raised] = page.columns;
      expect(
        page.columns.map(({ name, type, calculation }) => ({
          name,
          type,
          calculation,
        })),
      ).toEqual([
        { name: "Item", type: "text", calculation: null },
        { name: "Raised", type: "date", calculation: null },
        {
          name: "Chase by",
          type: "calculated_date",
          calculation: {
            start: { column: raised?.id },
            add: { length: { amount: 10, unit: "wd" } },
          },
        },
        {
          name: "Open for",
          type: "calculated_duration",
          calculation: { start: { column: raised?.id }, end: { today: true } },
        },
      ]);
      // Raised the given days before the day the seed was added, today in Fathom's time zone.
      const today = dayIn(
        (await createDataAccess(connection).readSettings()).timeZone,
      );
      expect(page.rows.map(({ days }) => days[String(raised?.id)])).toEqual(
        seededFollowUps.map(({ raisedDaysAgo }) =>
          addDays(today, -raisedDaysAgo),
        ),
      );
      expect(log).toHaveBeenCalledWith(
        "Added a private page with calculated columns",
      );
      expect(await seedPrivatePages(connection, organization)).toBe(false);

      // And, the seed data removed, so is it
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      expect(await pageNames()).toEqual([]);
      log.mockRestore();
    },
  );
});
