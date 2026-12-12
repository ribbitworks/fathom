// SPDX-License-Identifier: Apache-2.0

// A private page the Engineering Manager keeps: follow-ups, each with the day it was raised, and
// two calculated columns working out from it, when to chase it and how long it has been open. A
// development-only package, never in the runtime image.

import { type Database, privatePages, users } from "@fathom/db";
import type { FictionalOrganization } from "@fathom/fixtures";
import { addDays } from "@fathom/shared";
import { createDataAccess } from "@fathom/server/data";
import { and, eq, inArray } from "drizzle-orm";
import { accountDomain } from "./accounts.ts";
import { actorOf } from "./drafts.ts";

const maker = `engineering.manager@${accountDomain}`;

export const seededPageName = "Follow-ups";

// Each follow-up, raised the given number of days before the organization's day.
export const seededFollowUps = [
  { item: "Confirm the lab move date", raisedDaysAgo: 3 },
  { item: "Review the on-call rota", raisedDaysAgo: 12 },
  { item: "Agree the hiring panel", raisedDaysAgo: 25 },
] as const;

// Makes the page with its columns and rows, unless the Engineering Manager has it already.
// Returns whether it made it.
export async function seedPrivatePages(
  database: Database,
  organization: Pick<FictionalOrganization, "referenceDate">,
): Promise<boolean> {
  const pages = createDataAccess(database).privatePages;
  const actor = await actorOf(database, maker);
  if ((await pages.list(actor)).some(({ name }) => name === seededPageName)) {
    return false;
  }
  const general = {
    visibility: "general",
    multiple: false,
    required: false,
  } as const;
  const { result: page } = await pages.make(actor, {
    name: seededPageName,
    columns: [
      { name: "Item", type: "text", ...general },
      { name: "Raised", type: "date", ...general },
    ],
  });
  const [item, raised] = page.columns.map(({ id }) => id) as [string, string];
  await pages.addColumn(actor, page.id, {
    ...general,
    name: "Chase by",
    type: "calculated_date",
    calculation: {
      start: { column: raised },
      add: { length: { amount: 10, unit: "wd" } },
    },
  });
  await pages.addColumn(actor, page.id, {
    ...general,
    name: "Open for",
    type: "calculated_duration",
    calculation: { start: { column: raised }, end: { today: true } },
  });
  for (const { item: text, raisedDaysAgo } of seededFollowUps) {
    await pages.addRow(actor, page.id, {
      texts: { [item]: text },
      days: { [raised]: addDays(organization.referenceDate, -raisedDaysAgo) },
    });
  }
  return true;
}

// Removes the Engineering Manager's seeded page, leaving any other, as its maker, so its removal is
// recorded as any page's is.
export async function unseedPrivatePages(database: Database): Promise<void> {
  const seeded = await database
    .select({ id: privatePages.id })
    .from(privatePages)
    .where(
      and(
        eq(privatePages.name, seededPageName),
        inArray(
          privatePages.userId,
          database
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, maker)),
        ),
      ),
    );
  if (seeded.length === 0) return;
  const pages = createDataAccess(database).privatePages;
  const actor = await actorOf(database, maker);
  for (const { id } of seeded) await pages.remove(actor, id);
}
