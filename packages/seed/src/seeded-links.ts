// SPDX-License-Identifier: Apache-2.0

// A fictional Record column on Activities linking to Customers, with the customer some activities
// are for, and a lookup showing that customer's description, and removing them. A development-only
// package, never in the runtime image.

import {
  activities,
  type ChangeRecord,
  customers,
  type Database,
  drafts,
  fieldValues,
  fields,
  privateChanges,
  recordChanges,
  valueField,
} from "@fathom/db";
import { fictionalId } from "@fathom/fixtures";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { activityId } from "./activities.ts";
import { customerId } from "./projects.ts";
import { recorded } from "./recorded.ts";

export const forCustomerColumnId = fictionalId("field:activity-for-customer");
export const customerDescriptionColumnId = fictionalId(
  "field:activity-customer-description",
);

const forCustomerColumn = {
  tableName: "activities",
  name: "For customer",
  type: "record",
  linkedTable: "customers",
  visibility: "general",
  multiple: false,
  required: false,
};

const customerDescriptionColumn = {
  tableName: "activities",
  name: "Customer description",
  type: "lookup",
  linkedTable: "customers",
  visibility: "general",
  multiple: false,
  required: false,
  lookupVia: forCustomerColumnId,
  lookupShows: "description",
};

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

// The columns, the lookup first: a Record column a lookup follows can't be removed before the lookup.
const seededColumnIds = [customerDescriptionColumnId, forCustomerColumnId];

// Adds both columns, with the Record column's values, unless either is there already or the
// activities and customers they name aren't. Returns whether it added them.
export async function seedLinks(database: Database): Promise<boolean> {
  return database.transaction(async (transaction) => {
    const [column] = await transaction
      .select({ id: fields.id })
      .from(fields)
      .where(inArray(fields.id, seededColumnIds));
    const values = seededForCustomer.map((link) => ({
      activityId: activityId(link.project, link.activity),
      customerId: customerId(link.customer),
    }));
    const activitiesHeld = await transaction
      .select({ id: activities.id })
      .from(activities)
      .where(
        inArray(
          activities.id,
          values.map((value) => value.activityId),
        ),
      );
    const customersHeld = await transaction
      .select({ id: customers.id })
      .from(customers)
      .where(
        inArray(
          customers.id,
          values.map((value) => value.customerId),
        ),
      );
    if (
      column !== undefined ||
      activitiesHeld.length < values.length ||
      customersHeld.length <
        new Set(values.map((value) => value.customerId)).size
    ) {
      return false;
    }
    await transaction.insert(fields).values([
      { id: forCustomerColumnId, ...forCustomerColumn },
      { id: customerDescriptionColumnId, ...customerDescriptionColumn },
    ]);
    await transaction.insert(fieldValues).values(
      values.map((value) => ({
        fieldId: forCustomerColumnId,
        activityId: value.activityId,
        linkedCustomerId: value.customerId,
      })),
    );
    const linked = values.map((value): ChangeRecord => ({
      recordType: "activity",
      recordId: value.activityId,
      action: "changed",
      field: valueField(forCustomerColumnId),
      tier: "general",
      oldValue: null,
      newValue: { customers: [value.customerId] },
    }));
    await recordChanges(transaction, null, [
      ...recorded("field", forCustomerColumnId, "created", forCustomerColumn),
      ...recorded(
        "field",
        customerDescriptionColumnId,
        "created",
        customerDescriptionColumn,
      ),
      ...linked,
    ]);
    return true;
  });
}

// Removes the columns, with every value in them and every draft of them or that gives one a value,
// so the activities and customers they name can go.
export async function unseedLinks(database: Database): Promise<void> {
  const valueKey = valueField(forCustomerColumnId);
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
              sql`${table.fields} ? ${valueKey}::text`,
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
