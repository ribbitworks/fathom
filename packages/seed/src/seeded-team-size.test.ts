// SPDX-License-Identifier: Apache-2.0

// Tests for the fictional team size columns on Proposals, against a migrated PostgreSQL server: what
// is added, that seeding again adds nothing, and removing them.

import { type Database, fieldValues, fields, proposals } from "@fathom/db";
import {
  calculationProblem,
  calculationSchema,
  isCalculatedType,
} from "@fathom/shared";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { proposalId, seedProjects, unseedProjects } from "./projects.ts";
import {
  deliveryColumnId,
  finishColumnId,
  kickOffColumnId,
  seedTeamSize,
  teamNeededColumnId,
  teamSizeColumnId,
  unseedTeamSize,
} from "./seeded-team-size.ts";
import {
  type SeedTestDatabase,
  startSeedTestDatabase,
  type TestSeedCommand,
} from "./test-seed-command.ts";

let database: SeedTestDatabase;
let connection: Database;
let command: TestSeedCommand;

beforeAll(async () => {
  database = await startSeedTestDatabase();
  ({ connection, command } = database);
  await command.startClean();
});

afterAll(async () => {
  await database.remove();
});

beforeEach(async () => {
  await unseedTeamSize(connection);
  await unseedProjects(connection);
});

const referenceDate = "2026-11-08";
const seedTheProjects = () => seedProjects(connection, referenceDate, [], []);

const columnIds = [
  kickOffColumnId,
  deliveryColumnId,
  teamSizeColumnId,
  teamNeededColumnId,
  finishColumnId,
];

const columnsHeld = () =>
  connection.select().from(fields).where(inArray(fields.id, columnIds));

const valuesOf = (proposal: string) =>
  connection
    .select({
      fieldId: fieldValues.fieldId,
      number: fieldValues.number,
      date: fieldValues.date,
    })
    .from(fieldValues)
    .where(eq(fieldValues.proposalId, proposalId(proposal)));

describe("the seeded team size columns", () => {
  it("are added once, on Proposals, each calculation one the server takes", async () => {
    // Given the proposals
    await seedTheProjects();

    // When the columns are seeded twice
    expect(await seedTeamSize(connection, referenceDate)).toBe(true);
    expect(await seedTeamSize(connection, referenceDate)).toBe(false);

    // Then each is on Proposals, and each calculation is one the server takes for its type
    const columns = await columnsHeld();
    expect(columns.map(({ name }) => name).toSorted()).toEqual([
      "Delivery",
      "Finish",
      "Kick-off",
      "Team needed",
      "Team size",
    ]);
    for (const column of columns) {
      expect(column.tableName).toBe("proposals");
      if (isCalculatedType(column.type)) {
        const calculation = calculationSchema.parse(column.calculation);
        expect(calculationProblem(column.type, calculation)).toBe(undefined);
      }
    }
  });

  it("give one proposal a Delivery and another a Team size", async () => {
    // Given the proposals, with the columns seeded
    await seedTheProjects();
    await seedTeamSize(connection, referenceDate);

    // Then Cabin Wi-Fi Refresh has a typed Effort, a Kick-off and a Delivery, and no Team size

    const byColumn = async (proposal: string) =>
      new Map(
        (await valuesOf(proposal)).map(({ fieldId, ...held }) => [
          fieldId,
          held,
        ]),
      );
    const wifi = await byColumn("wifi");
    const [typed] = await connection
      .select({ estimateHours: proposals.estimateHours })
      .from(proposals)
      .where(eq(proposals.id, proposalId("wifi")));
    expect(typed?.estimateHours).toBe(2400);
    expect(wifi.get(kickOffColumnId)?.date).toBe("2027-03-28");
    expect(wifi.get(deliveryColumnId)?.date).toBe("2027-09-24");
    expect(wifi.has(teamSizeColumnId)).toBe(false);
    // And Harbour Cranes Upgrade has a Team size, and no Delivery
    const cranes = await byColumn("cranes");
    expect(cranes.get(teamSizeColumnId)?.number).toBe(2);
    expect(cranes.has(deliveryColumnId)).toBe(false);
  });

  it("aren't added without the proposals they fill in", async () => {
    expect(await seedTeamSize(connection, referenceDate)).toBe(false);
  });

  it("are removed with their values, so the proposals can be removed after them", async () => {
    // Given the proposals, with the columns seeded
    await seedTheProjects();
    await seedTeamSize(connection, referenceDate);

    // When the columns are removed
    await unseedTeamSize(connection);

    // Then neither they nor their values are left, and the proposals can go
    expect(await columnsHeld()).toEqual([]);
    expect(await valuesOf("wifi")).toEqual([]);
    expect(await unseedProjects(connection)).toEqual([]);
  });
});
