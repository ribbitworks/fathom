// SPDX-License-Identifier: Apache-2.0

// Tests for the fictional Record columns on Activities linking to Customers and Features, and the
// lookup following each, against a migrated PostgreSQL server: what is added, that seeding again adds
// nothing, and removing them.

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
import { seedFeatures, unseedFeatures } from "./features.ts";
import {
  customerId,
  featureId,
  seedProjects,
  unseedProjects,
} from "./projects.ts";
import { seedReleases, unseedReleases } from "./releases.ts";
import {
  customerDescriptionColumnId,
  featureCycleColumnId,
  featureReleaseColumnId,
  forCustomerColumnId,
  forFeatureColumnId,
  seededForCustomer,
  seededForFeature,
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
  await unseedFeatures(connection, []);
  await unseedProjects(connection);
  await unseedReleases(connection);
});

const today = "2026-11-08";
const seedThePlan = async () => {
  await seedReleases(connection, today);
  await seedFeatures(connection, today, []);
  await seedProjects(connection, today, [], []);
};

const valuesHeld = (fieldId = forCustomerColumnId) =>
  connection
    .select({
      activityId: fieldValues.activityId,
      customerId: fieldValues.linkedCustomerId,
      featureId: fieldValues.linkedFeatureId,
    })
    .from(fieldValues)
    .where(eq(fieldValues.fieldId, fieldId));

describe("the seeded Record column", () => {
  it("is added once, on Activities, linking each activity to its customer", async () => {
    // Given the features, and the projects with their activities and customers
    await seedThePlan();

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
          featureId: null,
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

  it("comes with one linking to Features, and lookups of each one's target cycle and release", async () => {
    await seedThePlan();
    await seedLinks(connection);

    for (const [id, lookupShows] of [
      [featureCycleColumnId, "targetCycle"],
      [featureReleaseColumnId, "release"],
    ] as const) {
      const [lookup] = await connection
        .select()
        .from(fields)
        .where(eq(fields.id, id));
      expect(lookup).toMatchObject({
        tableName: "activities",
        type: "lookup",
        linkedTable: "features",
        lookupVia: forFeatureColumnId,
        lookupShows,
      });
    }
    const linked = await valuesHeld(forFeatureColumnId);
    expect(linked).toHaveLength(seededForFeature.length);
    expect(linked).toEqual(
      expect.arrayContaining(
        seededForFeature.map((link) => ({
          activityId: activityId(link.project, link.activity),
          customerId: null,
          featureId: featureId(link.feature),
        })),
      ),
    );
  });

  it("isn't added without the activities, customers and features it links", async () => {
    expect(await seedLinks(connection)).toBe(false);
    await seedProjects(connection, today, [], []);
    expect(await seedLinks(connection)).toBe(false);
  });

  it("is removed with its values and its lookup, so the features and projects can be removed after it", async () => {
    await seedThePlan();
    await seedLinks(connection);

    await unseedLinks(connection);

    expect(await valuesHeld()).toEqual([]);
    expect(await valuesHeld(forFeatureColumnId)).toEqual([]);
    expect(
      await connection
        .select({ id: fields.id })
        .from(fields)
        .where(eq(fields.id, customerDescriptionColumnId)),
    ).toEqual([]);
    expect(await unseedFeatures(connection, [])).toEqual([]);
    expect(await unseedProjects(connection)).toEqual([]);
  });
});
