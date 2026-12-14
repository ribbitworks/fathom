// SPDX-License-Identifier: Apache-2.0

// Tests for the seed's shared views kept on later days, against a migrated PostgreSQL server: the
// days they keep, saved once, and removed with the seed data.

import { type Database, savedViews } from "@fathom/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { seededViews, seedSavedViews } from "./saved-views.ts";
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

const held = () =>
  connection
    .select({
      table: savedViews.tableName,
      name: savedViews.name,
      scope: savedViews.scope,
    })
    .from(savedViews);

describe("the seed's shared views", () => {
  it("keeps People on the first later change of reporting lines, Capacity's People on the next quarter, and Features by feature team", () => {
    const [people, capacity, features] = seededViews(organization);
    const later = organization.reportingLines
      .map(({ fromDate }) => fromDate)
      .filter((day) => day > organization.referenceDate)
      .sort();

    expect(people).toEqual({
      table: "people",
      name: "Next reorganization",
      definition: { day: later[0] },
    });
    expect(capacity).toEqual({
      table: "capacity",
      name: "Next quarter",
      definition: { grouping: "manager", day: "2027-01-01" },
    });
    expect(features).toEqual({
      table: "feature-assignments",
      name: "By feature team",
      definition: { grouping: "feature-team" },
    });
  });

  it("keeps no People view where no reporting line changes later", () => {
    expect(
      seededViews({
        referenceDate: organization.referenceDate,
        reportingLines: [],
      }).map(({ table }) => table),
    ).toEqual(["capacity", "feature-assignments"]);
  });

  it(
    "are saved once, shared, and removed with the seed data",
    wholeSeedWork,
    async () => {
      const { command } = database;
      await command.startClean();
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

      // When the seed data is added, then again
      expect(await seedCommand(["seed"], command.environment())).toBe(0);

      // Then every view is shared, said so, and none is added again
      expect(
        (await held()).toSorted((one, other) =>
          one.name.localeCompare(other.name),
        ),
      ).toEqual([
        {
          table: "feature-assignments",
          name: "By feature team",
          scope: "shared",
        },
        { table: "capacity", name: "Next quarter", scope: "shared" },
        { table: "people", name: "Next reorganization", scope: "shared" },
      ]);
      expect(log).toHaveBeenCalledWith("Added shared saved views");
      expect(await seedSavedViews(connection, organization)).toBe(false);

      // And, the seed data removed, so are they
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      expect(await held()).toEqual([]);
      log.mockRestore();
    },
  );
});
