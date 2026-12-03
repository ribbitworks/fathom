// SPDX-License-Identifier: Apache-2.0

// People who have left but whom the plan still names, as an owner or in a Record column. Part of the
// data access layer.

import {
  type Database,
  drafts,
  fieldValues,
  people,
  privateChanges,
  projects,
  proposals,
} from "@fathom/db";
import type { Permission } from "@fathom/shared";
import {
  and,
  eq,
  inArray,
  isNotNull,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ownFieldsSeen, publishedFieldsSeen } from "./drafts.ts";

// Every identifier in a draft's fields, whichever of them holds it.
const identifiersIn = (fields: SQL) =>
  sql<string>`(regexp_matches(${fields}::text, '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', 'g'))[1]::uuid`;

// Only those the reader's own plan names, live or drafted as they see it, so a role that doesn't see
// end dates learns of nobody else.
export async function readNamedLeavers(
  database: Database,
  reader: Actor,
  today: string,
): Promise<Set<string>> {
  const sees = (permission: Permission) =>
    reader.permissions.includes(permission);
  const owning = sees("plan:view") ? ["project", "proposal"] : [];
  const linking =
    sees("features:view") && sees("people:view") ? ["feature", "activity"] : [];
  const seenKinds = [...owning, ...linking];
  // Whether the reader sees any record of these kinds, for a live read to be left out by.
  const seen = (kinds: string[]) => sql`${kinds.length > 0}`;
  const left = await database
    .select({ id: people.id })
    .from(people)
    .where(
      and(
        lt(people.endDate, today),
        or(
          ...[projects, proposals].map((table) =>
            inArray(
              people.id,
              database
                .select({ id: table.ownerId })
                .from(table)
                .where(seen(owning)),
            ),
          ),
          inArray(
            people.id,
            database
              .select({ id: fieldValues.linkedPersonId })
              .from(fieldValues)
              .where(
                and(
                  seen(linking),
                  or(
                    isNotNull(fieldValues.featureId),
                    isNotNull(fieldValues.activityId),
                  ),
                ),
              ),
          ),
          inArray(
            people.id,
            database
              .select({
                id: identifiersIn(publishedFieldsSeen(reader.user.id)),
              })
              .from(drafts)
              .where(inArray(drafts.recordType, seenKinds)),
          ),
          inArray(
            people.id,
            database
              .select({ id: identifiersIn(ownFieldsSeen) })
              .from(privateChanges)
              .where(
                and(
                  inArray(privateChanges.recordType, seenKinds),
                  eq(privateChanges.userId, reader.user.id),
                ),
              ),
          ),
        ),
      ),
    );
  return new Set(left.map(({ id }) => id));
}
