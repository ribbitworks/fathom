// SPDX-License-Identifier: Apache-2.0

// Recording in the access history that a reader saw a record's Personal or Confidential data, as
// reading its page would. Part of the data access layer.

import type { Database } from "@fathom/db";
import { recordsReads, type Tier } from "@fathom/shared";
import { type Actor, seesSensitivity } from "../access.ts";
import { type PrivateView, recordPersonalView } from "./history.ts";
import type { ShownKind } from "./shown-records.ts";
import { readTimeZone } from "./today.ts";

// Records reads of data in a class beyond General: naming the person for a person's, with the action
// given, and nobody for a planned hire's or another record's, each view recorded once.
export async function recordSensitiveReads(
  database: Database,
  actor: Actor,
  read: readonly { record: { kind: ShownKind; id: string }; dataClass: Tier }[],
  personAction: PrivateView,
): Promise<void> {
  const views = new Map<string, [PrivateView, string | null]>();
  for (const { record, dataClass } of read) {
    if (!recordsReads(dataClass)) continue;
    const view: [PrivateView, string | null] =
      record.kind === "person"
        ? [personAction, record.id]
        : [
            record.kind === "hire" && seesSensitivity(actor, "hiring-plan")
              ? "hiring-plan-viewed"
              : "personal-viewed",
            null,
          ];
    views.set(view.join(" "), view);
  }
  if (views.size === 0) return;
  const timeZone = await readTimeZone(database);
  for (const [action, subjectId] of views.values()) {
    await recordPersonalView(
      database,
      actor.user.id,
      timeZone,
      action,
      subjectId,
    );
  }
}

// Records a read of one record's data in a class beyond General.
export const recordSensitiveRead = async (
  database: Database,
  actor: Actor,
  record: { kind: ShownKind; id: string },
  dataClass: Tier,
  personAction: PrivateView,
): Promise<void> =>
  recordSensitiveReads(database, actor, [{ record, dataClass }], personAction);
