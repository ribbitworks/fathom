// SPDX-License-Identifier: Apache-2.0

// The settings each account keeps for itself, read and changed by the account alone. They are its
// own, so the change history doesn't record them.

import { accountSettings, type Database, type Reader } from "@fathom/db";
import {
  type AccountSettings,
  type AccountSettingsChange,
  defaultAccountSettings,
  inSidebarOrder,
  sidebarSectionSchema,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";

// A section kept before the sidebar lost it is left out rather than refused.
const knownSections = (stored: readonly string[]) =>
  inSidebarOrder(
    stored.flatMap((section) => {
      const known = sidebarSectionSchema.safeParse(section);
      return known.success ? [known.data] : [];
    }),
  );

export async function readAccountSettings(
  reader: Reader,
  actor: Actor,
): Promise<AccountSettings> {
  const [row] = await reader
    .select({ foldedSections: accountSettings.foldedSections })
    .from(accountSettings)
    .where(eq(accountSettings.userId, actor.user.id));
  return row === undefined
    ? defaultAccountSettings
    : { foldedSections: knownSections(row.foldedSections) };
}

export async function changeAccountSettings(
  database: Database,
  actor: Actor,
  change: AccountSettingsChange,
): Promise<AccountSettings> {
  const values =
    change.foldedSections === undefined
      ? {}
      : { foldedSections: inSidebarOrder(change.foldedSections) };
  if (Object.keys(values).length > 0) {
    await database
      .insert(accountSettings)
      .values({ userId: actor.user.id, ...values })
      .onConflictDoUpdate({ target: accountSettings.userId, set: values });
  }
  return readAccountSettings(database, actor);
}
