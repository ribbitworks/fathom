// SPDX-License-Identifier: Apache-2.0

// Fictional Record columns on Activities, linking to the customer and the feature some activities are
// for, with lookups showing that customer's description, and that feature's target cycle and release, and
// removing them. A development-only package, never in the runtime image.

import {
  activities,
  type ChangeRecord,
  customers,
  type Database,
  drafts,
  features,
  fieldValues,
  fields,
  privateChanges,
  recordChanges,
  valueField,
} from "@fathom/db";
import { fictionalId } from "@fathom/fixtures";
import { featureReleaseColumnKey } from "@fathom/shared";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { activityId } from "./activities.ts";
import { customerId, featureId } from "./projects.ts";
import { recorded } from "./recorded.ts";

export const forCustomerColumnId = fictionalId("field:activity-for-customer");
export const customerDescriptionColumnId = fictionalId(
  "field:activity-customer-description",
);
export const forFeatureColumnId = fictionalId("field:activity-for-feature");
export const featureCycleColumnId = fictionalId("field:activity-feature-cycle");
export const featureReleaseColumnId = fictionalId(
  "field:activity-feature-release",
);

const shared = {
  tableName: "activities",
  visibility: "general",
  multiple: false,
  required: false,
};

// Each Record column, then the lookups following it.
const seededColumns = [
  {
    id: forCustomerColumnId,
    settings: {
      ...shared,
      name: "For customer",
      type: "record",
      linkedTable: "customers",
    },
  },
  {
    id: customerDescriptionColumnId,
    settings: {
      ...shared,
      name: "Customer description",
      type: "lookup",
      linkedTable: "customers",
      lookupVia: forCustomerColumnId,
      lookupShows: "description",
    },
  },
  {
    id: forFeatureColumnId,
    settings: {
      ...shared,
      name: "For feature",
      type: "record",
      linkedTable: "features",
    },
  },
  {
    id: featureCycleColumnId,
    settings: {
      ...shared,
      name: "Feature's cycle",
      type: "lookup",
      linkedTable: "features",
      lookupVia: forFeatureColumnId,
      lookupShows: "targetCycle",
    },
  },
  {
    id: featureReleaseColumnId,
    settings: {
      ...shared,
      name: "Feature's release",
      type: "lookup",
      linkedTable: "features",
      lookupVia: forFeatureColumnId,
      lookupShows: featureReleaseColumnKey,
    },
  },
];

// The customer each activity is for, by the activity's project and key.
export const seededForCustomer: readonly {
  project: string;
  activity: string;
  customer: string;
}[] = [
  { project: "crane-control", activity: "data-migration", customer: "harbour" },
  {
    project: "crane-control",
    activity: "operator-training",
    customer: "harbour",
  },
  {
    project: "transit-displays",
    activity: "warranty-support",
    customer: "transit",
  },
];

// The feature each activity is for, by the activity's project and key.
export const seededForFeature: readonly {
  project: string;
  activity: string;
  feature: string;
}[] = [
  {
    project: "crane-control",
    activity: "data-migration",
    feature: "offline-sync",
  },
  {
    project: "transit-displays",
    activity: "warranty-support",
    feature: "mobile-approvals",
  },
];

// The lookups first: a Record column a lookup follows can't be removed before the lookup.
const seededColumnIds = seededColumns.map(({ id }) => id).toReversed();

// Whether every record the columns name is there.
async function holdsAll(
  transaction: Pick<Database, "select">,
  table: typeof activities | typeof customers | typeof features,
  ids: readonly string[],
): Promise<boolean> {
  const held = await transaction
    .select({ id: table.id })
    .from(table)
    .where(inArray(table.id, [...ids]));
  return held.length === new Set(ids).size;
}

// Adds the columns, with the Record columns' values, unless any is there already or a record they
// name isn't. Returns whether it added them.
export async function seedLinks(database: Database): Promise<boolean> {
  return database.transaction(async (transaction) => {
    const [column] = await transaction
      .select({ id: fields.id })
      .from(fields)
      .where(inArray(fields.id, seededColumnIds));
    const forCustomers = seededForCustomer.map((link) => ({
      activityId: activityId(link.project, link.activity),
      customerId: customerId(link.customer),
    }));
    const forFeatures = seededForFeature.map((link) => ({
      activityId: activityId(link.project, link.activity),
      featureId: featureId(link.feature),
    }));
    const missing =
      !(await holdsAll(
        transaction,
        activities,
        [...forCustomers, ...forFeatures].map((value) => value.activityId),
      )) ||
      !(await holdsAll(
        transaction,
        customers,
        forCustomers.map((value) => value.customerId),
      )) ||
      !(await holdsAll(
        transaction,
        features,
        forFeatures.map((value) => value.featureId),
      ));
    if (column !== undefined || missing) return false;
    await transaction
      .insert(fields)
      .values(seededColumns.map(({ id, settings }) => ({ id, ...settings })));
    await transaction.insert(fieldValues).values([
      ...forCustomers.map((value) => ({
        fieldId: forCustomerColumnId,
        activityId: value.activityId,
        linkedCustomerId: value.customerId,
      })),
      ...forFeatures.map((value) => ({
        fieldId: forFeatureColumnId,
        activityId: value.activityId,
        linkedFeatureId: value.featureId,
      })),
    ]);
    const linkedTo = (
      fieldId: string,
      recordId: string,
      newValue: Record<string, string[]>,
    ): ChangeRecord => ({
      recordType: "activity",
      recordId,
      action: "changed",
      field: valueField(fieldId),
      tier: "general",
      oldValue: null,
      newValue,
    });
    await recordChanges(transaction, null, [
      ...seededColumns.flatMap(({ id, settings }) =>
        recorded("field", id, "created", settings),
      ),
      ...forCustomers.map((value) =>
        linkedTo(forCustomerColumnId, value.activityId, {
          customers: [value.customerId],
        }),
      ),
      ...forFeatures.map((value) =>
        linkedTo(forFeatureColumnId, value.activityId, {
          features: [value.featureId],
        }),
      ),
    ]);
    return true;
  });
}

// Removes the columns, with every value in them and every draft of them or that gives one a value,
// so the records they name can go.
export async function unseedLinks(database: Database): Promise<void> {
  const valueKeys = [forCustomerColumnId, forFeatureColumnId].map(valueField);
  await database.transaction(async (transaction) => {
    for (const table of [drafts, privateChanges]) {
      await transaction
        .delete(table)
        .where(
          or(
            and(
              eq(table.recordType, "field"),
              inArray(table.recordId, seededColumnIds),
            ),
            and(
              eq(table.recordType, "activity"),
              or(
                ...valueKeys.map((key) => sql`${table.fields} ? ${key}::text`),
              ),
            ),
          ),
        );
    }
    for (const columnId of seededColumnIds) {
      const [column] = await transaction
        .delete(fields)
        .where(eq(fields.id, columnId))
        .returning();
      if (column === undefined) continue;
      const { id, ...settings } = column;
      await recordChanges(
        transaction,
        null,
        recorded("field", id, "deleted", settings),
      );
    }
  });
}
