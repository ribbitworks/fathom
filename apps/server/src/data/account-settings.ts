// SPDX-License-Identifier: Apache-2.0

// The settings each account keeps for itself, read and changed by the account alone. They are its
// own, so the change history doesn't record them.

import { accountSettings, type Database, type Reader } from "@fathom/db";
import {
  type AccountSettings,
  type AccountSettingsChange,
  defaultAccountSettings,
  inSidebarOrder,
  knownAccountSettings,
} from "@fathom/shared";
import { eq, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";

export async function readAccountSettings(
  reader: Reader,
  actor: Actor,
): Promise<AccountSettings> {
  const [row] = await reader
    .select({
      foldedSections: accountSettings.foldedSections,
      lastPages: accountSettings.lastPages,
    })
    .from(accountSettings)
    .where(eq(accountSettings.userId, actor.user.id));
  return row === undefined ? defaultAccountSettings : knownAccountSettings(row);
}

export async function changeAccountSettings(
  database: Database,
  actor: Actor,
  change: AccountSettingsChange,
): Promise<AccountSettings> {
  const foldedSections =
    change.foldedSections === undefined
      ? {}
      : { foldedSections: inSidebarOrder(change.foldedSections) };
  const lastPages = change.lastPages;
  if (change.foldedSections !== undefined || lastPages !== undefined) {
    await database
      .insert(accountSettings)
      .values({ userId: actor.user.id, ...foldedSections, lastPages })
      .onConflictDoUpdate({
        target: accountSettings.userId,
        set: {
          ...foldedSections,
          ...(lastPages === undefined
            ? {}
            : {
                lastPages: sql`${accountSettings.lastPages} || ${JSON.stringify(lastPages)}::jsonb`,
              }),
        },
      });
  }
  return readAccountSettings(database, actor);
}
