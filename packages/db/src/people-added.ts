// SPDX-License-Identifier: Apache-2.0

// Adding people with the details every person has from the start, including those kept by day.

import { randomUUID } from "node:crypto";
import type { Database } from "./client.ts";
import { datedRows } from "./dated-values.ts";
import { datedValues, people } from "./schema.ts";

// A person to add: their row, with their position and whether they are a manager, which hold from the
// start.
export type PersonAdded = typeof people.$inferInsert & {
  positionId: string;
  isManager?: boolean | undefined;
};

// A person's first dated values.
export const firstDatedValues = ({
  id,
  positionId,
  isManager = false,
}: { id: string } & Pick<PersonAdded, "positionId" | "isManager">) =>
  datedRows({ personId: id, positionId, isManager }, null);

// Gives the ids in the order the people are given.
export async function insertPeople(
  writer: Pick<Database, "insert">,
  added: readonly PersonAdded[],
): Promise<string[]> {
  if (added.length === 0) return [];
  const withIds = added.map((person) => ({
    ...person,
    id: person.id ?? randomUUID(),
  }));
  await writer.insert(people).values(
    withIds.map(
      ({ id, preferredName, employeeId, startDate, endDate, stateId }) => ({
        id,
        preferredName,
        employeeId,
        startDate,
        endDate,
        stateId,
      }),
    ),
  );
  await writer
    .insert(datedValues)
    .values(withIds.flatMap((person) => firstDatedValues(person)));
  return withIds.map(({ id }) => id);
}
