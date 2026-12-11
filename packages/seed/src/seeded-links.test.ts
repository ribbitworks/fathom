// SPDX-License-Identifier: Apache-2.0

// Tests for the fictional Record column on Activities linking to Customers, and the lookup following
// it, against a migrated PostgreSQL server: what is added, that seeding again adds nothing, and
// removing them.

import {
  changes,
  type Database,
  fieldValues,
  fields,
  valueField,
} from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityId } from "./activities.ts";
import { customerId, seedProjects, unseedProjects } from "./projects.ts";
import {
  customerDescriptionColumnId,
  forCustomerColumnId,
  seededForCustomer,
  seedLinks,
  unseedLinks,
} from "./seeded-links.ts";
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
  await unseedLinks(connection);
  await unseedProjects(connection);
});

const seedTheProjects = () => seedProjects(connection, "2026-11-08", [], []);

const valuesHeld = () =>
  connection
    .select({
      activityId: fieldValues.activityId,
      customerId: fieldValues.linkedCustomerId,
    })
    .from(fieldValues)
    .where(eq(fieldValues.fieldId, forCustomerColumnId));

describe("the seeded Record column", () => {
  it("is added once, on Activities, linking each activity to its customer", async () => {
    // Given the projects with their activities and customers
    await seedTheProjects();

    // When the column is seeded twice
    expect(await seedLinks(connection)).toBe(true);
    expect(await seedLinks(connection)).toBe(false);

    // Then it links to Customers, with each activity's customer
    const [column] = await connection
      .select()
      .from(fields)
      .where(eq(fields.id, forCustomerColumnId));
    expect(column).toMatchObject({
      tableName: "activities",
      type: "record",
      linkedTable: "customers",
    });
    // And a lookup follows it, showing each activity's customer's Description
    const [lookup] = await connection
      .select()
      .from(fields)
      .where(eq(fields.id, customerDescriptionColumnId));
    expect(lookup).toMatchObject({
      tableName: "activities",
      type: "lookup",
      linkedTable: "customers",
      lookupVia: forCustomerColumnId,
      lookupShows: "description",
    });
    expect(
      (await valuesHeld()).toSorted((one, other) =>
        String(one.activityId).localeCompare(String(other.activityId)),
      ),
    ).toEqual(
      seededForCustomer
        .map((link) => ({
          activityId: activityId(link.project, link.activity),
          customerId: customerId(link.customer),
        }))
        .toSorted((one, other) =>
          one.activityId.localeCompare(other.activityId),
        ),
    );

    // And each activity's history names its customer as a linked record, not as list choices
    const linked = await connection
      .select({ recordId: changes.recordId, newValue: changes.newValue })
      .from(changes)
      .where(eq(changes.field, valueField(forCustomerColumnId)));
    expect(
      linked.toSorted((one, other) =>
        one.recordId.localeCompare(other.recordId),
      ),
    ).toEqual(
      seededForCustomer
        .map((link) => ({
          recordId: activityId(link.project, link.activity),
          newValue: { customers: [customerId(link.customer)] },
        }))
        .toSorted((one, other) => one.recordId.localeCompare(other.recordId)),
    );
  });

  it("isn't added without the activities it links", async () => {
    expect(await seedLinks(connection)).toBe(false);
  });

  it("is removed with its values and its lookup, so the projects can be removed after it", async () => {
    await seedTheProjects();
    await seedLinks(connection);

    await unseedLinks(connection);

    expect(await valuesHeld()).toEqual([]);
    expect(
      await connection
        .select({ id: fields.id })
        .from(fields)
        .where(eq(fields.id, customerDescriptionColumnId)),
    ).toEqual([]);
    expect(await unseedProjects(connection)).toEqual([]);
  });
});
