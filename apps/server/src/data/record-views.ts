// SPDX-License-Identifier: Apache-2.0

// Recording in the access history that a reader saw a record's Personal or Confidential data, as
// reading its page would. Part of the data access layer.

import type { Database } from "@fathom/db";
import type { Tier } from "@fathom/shared";
import { type Actor, seesSensitivity } from "../access.ts";
import { type PrivateView, recordPersonalView } from "./history.ts";
import type { ShownKind } from "./shown-records.ts";
import { readTimeZone } from "./today.ts";

// Records a read of data in a class beyond General: naming the person for a person's, with the
// action given, and nobody for a planned hire's or another record's.
export async function recordSensitiveRead(
  database: Database,
  actor: Actor,
  record: { kind: ShownKind; id: string },
  dataClass: Tier,
  personAction: PrivateView,
): Promise<void> {
  if (dataClass === "general") return;
  const timeZone = await readTimeZone(database);
  const recordView = (action: PrivateView, subjectId: string | null = null) =>
    recordPersonalView(database, actor.user.id, timeZone, action, subjectId);
  if (record.kind === "person") return recordView(personAction, record.id);
  if (record.kind === "hire") {
    return recordView(
      seesSensitivity(actor, "hiring-plan")
        ? "hiring-plan-viewed"
        : "personal-viewed",
    );
  }
  return recordView("personal-viewed");
}
