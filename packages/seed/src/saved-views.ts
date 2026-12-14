// SPDX-License-Identifier: Apache-2.0

// Shared saved views the Engineering Director keeps: People on the first later change of reporting
// lines, Capacity's People on the next quarter's first month, and Capacity's Features by feature
// team. A development-only package, never in the runtime image.

import { type Database, savedViews, users } from "@fathom/db";
import type { FictionalOrganization } from "@fathom/fixtures";
import {
  addToMonth,
  monthOf,
  monthsInQuarter,
  quarterStart,
  type ViewDefinition,
  type ViewTable,
} from "@fathom/shared";
import { createDataAccess } from "@fathom/server/data";
import { and, eq, inArray } from "drizzle-orm";
import { accountDomain } from "./accounts.ts";
import { actorOf } from "./drafts.ts";

const director = `engineering.director@${accountDomain}`;

interface SeededView {
  table: ViewTable;
  name: string;
  definition: ViewDefinition;
}

// The views, those kept on a day on one after the organization's own.
export function seededViews(
  organization: Pick<FictionalOrganization, "referenceDate" | "reportingLines">,
): SeededView[] {
  const { referenceDate } = organization;
  const [reorganization] = organization.reportingLines
    .map(({ fromDate }) => fromDate)
    .filter((day) => day > referenceDate)
    .sort();
  const nextQuarter = addToMonth(
    quarterStart(monthOf(referenceDate)),
    monthsInQuarter,
  );
  return [
    ...(reorganization === undefined
      ? []
      : [
          {
            table: "people" as const,
            name: "Next reorganization",
            definition: { day: reorganization },
          },
        ]),
    {
      table: "capacity",
      name: "Next quarter",
      definition: { grouping: "manager", day: `${nextQuarter}-01` },
    },
    {
      table: "feature-assignments",
      name: "By feature team",
      definition: { grouping: "feature-team" },
    },
  ];
}

// Saves each view not saved yet, as the Engineering Director. Returns whether it saved any.
export async function seedSavedViews(
  database: Database,
  organization: FictionalOrganization,
): Promise<boolean> {
  const data = createDataAccess(database);
  const actor = await actorOf(database, director);
  let saved = false;
  for (const { table, name, definition } of seededViews(organization)) {
    const [held] = await database
      .select({ id: savedViews.id })
      .from(savedViews)
      .where(and(eq(savedViews.tableName, table), eq(savedViews.name, name)));
    if (held !== undefined) continue;
    await data.views.create(actor, table, {
      name,
      scope: "shared",
      definition,
    });
    saved = true;
  }
  return saved;
}

// Removes the views the Engineering Director saved under the seeded names, leaving any other.
export async function unseedSavedViews(
  database: Database,
  organization: FictionalOrganization,
): Promise<void> {
  const makers = database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, director));
  for (const { table, name } of seededViews(organization)) {
    await database
      .delete(savedViews)
      .where(
        and(
          eq(savedViews.tableName, table),
          eq(savedViews.name, name),
          inArray(savedViews.createdBy, makers),
        ),
      );
  }
}
