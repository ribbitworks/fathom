// SPDX-License-Identifier: Apache-2.0

// The settings each account keeps for itself, read and changed by the account alone. They are its
// own, so the change history doesn't record them.

import { accountSettings, type Database, type Reader } from "@fathom/db";
import {
  type AccountSettings,
  type AccountSettingsChange,
  defaultAccountSettings,
  knownAccountSettings,
  withSettingsChange,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";

// The settings kept for the account, read under a lock when changing them.
async function keptSettings(
  reader: Reader,
  actor: Actor,
  locking: boolean,
): Promise<AccountSettings> {
  const reading = reader
    .select({
      foldedSections: accountSettings.foldedSections,
      lastPages: accountSettings.lastPages,
      newestFirst: accountSettings.newestFirst,
    })
    .from(accountSettings)
    .where(eq(accountSettings.userId, actor.user.id));
  const [row] = await (locking ? reading.for("update") : reading);
  return row === undefined ? defaultAccountSettings : knownAccountSettings(row);
}

export const readAccountSettings = (reader: Reader, actor: Actor) =>
  keptSettings(reader, actor, false);

// The change is applied to the settings as kept, one change at a time, so changes from several
// browsers each keep what the others changed.
export async function changeAccountSettings(
  database: Database,
  actor: Actor,
  change: AccountSettingsChange,
): Promise<AccountSettings> {
  if (Object.values(change).every((part) => part === undefined))
    return readAccountSettings(database, actor);
  return database.transaction(async (transaction) => {
    await transaction
      .insert(accountSettings)
      .values({ userId: actor.user.id })
      .onConflictDoNothing();
    const changed = withSettingsChange(
      await keptSettings(transaction, actor, true),
      change,
    );
    await transaction
      .update(accountSettings)
      .set(changed)
      .where(eq(accountSettings.userId, actor.user.id));
    return changed;
  });
}
