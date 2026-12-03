// SPDX-License-Identifier: Apache-2.0

// People who have left but whom the plan still names, as an owner or in a Record column. Part of the
// data access layer.

import {
  drafts,
  fieldValues,
  people,
  privateChanges,
  projects,
  proposals,
  type Reader,
} from "@fathom/db";
import { type Permission, seesEmployment } from "@fathom/shared";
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
import { hiddenPeople } from "./listed-people.ts";
import { readToday } from "./settings.ts";

// A project's or proposal's drafted owner, and the people a feature's or activity's drafted Record
// columns link to. Only fields that hold people are read, so an identifier typed in a note names nobody.
const draftedOwner = (fields: SQL) =>
  sql<string>`(${fields}->>'ownerId')::uuid`;
const draftedLinks = (fields: SQL) =>
  sql<string>`(jsonb_path_query(${fields}, '$.*.people[*]') #>> '{}')::uuid`;

// Only those the reader's own plan names, live or drafted as they see it, so a role that doesn't see
// end dates learns of nobody else.
export async function readNamedLeavers(
  database: Reader,
  reader: Actor,
  today: string,
): Promise<Set<string>> {
  const sees = (permission: Permission) =>
    reader.permissions.includes(permission);
  const owning = sees("plan:view") ? ["project", "proposal"] : [];
  const linking =
    sees("features:view") && sees("people:view") ? ["feature", "activity"] : [];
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
          ...[
            { kinds: owning, idOf: draftedOwner },
            { kinds: linking, idOf: draftedLinks },
          ].flatMap(({ kinds, idOf }) => [
            inArray(
              people.id,
              database
                .select({ id: idOf(publishedFieldsSeen(reader.user.id)) })
                .from(drafts)
                .where(inArray(drafts.recordType, kinds)),
            ),
            inArray(
              people.id,
              database
                .select({ id: idOf(ownFieldsSeen) })
                .from(privateChanges)
                .where(
                  and(
                    inArray(privateChanges.recordType, kinds),
                    eq(privateChanges.userId, reader.user.id),
                  ),
                ),
            ),
          ]),
        ),
      ),
    );
  return new Set(left.map(({ id }) => id));
}

// Those among the people given whom the actor isn't told of, on People or by its own plan: to them, no one
// in People. A save that named one would otherwise bring back their name.
export async function untoldPeople(
  database: Reader,
  actor: Actor,
  ids: readonly string[],
): Promise<ReadonlySet<string>> {
  if (ids.length === 0 || seesEmployment(actor)) return new Set();
  const today = await readToday(database);
  const hidden = await hiddenPeople(database, actor, ids, "people", today);
  if (hidden.size === 0) return hidden;
  const named = await readNamedLeavers(database, actor, today);
  return new Set([...hidden].filter((id) => !named.has(id)));
}
