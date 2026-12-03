// SPDX-License-Identifier: Apache-2.0

// Planned hires, drafted through the server's API from the People table, where each is a row.

import {
  columnValueMaps,
  type HireChange,
  type HireFill,
  type HireRequest,
  optionalColumnValueMaps,
  type Person,
  requestedColumnValueMapsOf,
  savedPeopleAnswerSchema,
  savedSchema,
  type SomeRequestedColumnValues,
} from "@fathom/shared";
import { z } from "zod";
import { sendDeleteFor, sendJsonFor } from "./api.ts";
import type { RowChange, RowRequest } from "./people-rows.ts";
import type { Saved } from "./saving.ts";

const hirePath = (id: string) => `/api/planned-hires/${encodeURIComponent(id)}`;

// A requisition from the ID column: none when it is cleared, so the hire is given a temporary ID.
const requisitionOf = (id: string) => (id.trim() === "" ? null : id);

// A name from the Name column: none when it is empty.
const nameOf = (name: string) => (name.trim() === "" ? null : name);

// The request that adds a hire, from a new row of the People table.
export function hireRequest(row: RowRequest): HireRequest {
  const requested: SomeRequestedColumnValues = row;
  return {
    name: nameOf(row.preferredName),
    requisition: requisitionOf(row.employeeId),
    positionId: row.positionId,
    targetDate: row.startDate ?? null,
    managerId: row.managerId ?? null,
    isManager: row.isManager ?? false,
    ...(row.stateId === undefined ? {} : { stateId: row.stateId }),
    values: row.values,
    links: row.links,
    ...requestedColumnValueMapsOf(
      optionalColumnValueMaps,
      // The map is one of the row's own.
      // eslint-disable-next-line security/detect-object-injection
      (map) => requested[map],
    ),
  };
}

// The change to a hire that a change to its row makes.
export function hireChange(change: RowChange): HireChange {
  const changed: SomeRequestedColumnValues = change;
  return {
    ...(change.preferredName === undefined
      ? {}
      : { name: nameOf(change.preferredName) }),
    ...(change.employeeId === undefined
      ? {}
      : { requisition: requisitionOf(change.employeeId) }),
    ...(change.positionId === undefined
      ? {}
      : { positionId: change.positionId }),
    ...(change.startDate === undefined ? {} : { targetDate: change.startDate }),
    ...(change.stateId === undefined ? {} : { stateId: change.stateId }),
    ...(change.managerId === undefined ? {} : { managerId: change.managerId }),
    ...(change.isManager === undefined ? {} : { isManager: change.isManager }),
    ...(change.values === undefined ? {} : { values: change.values }),
    ...requestedColumnValueMapsOf(
      columnValueMaps,
      // The map is one of the change's own.
      // eslint-disable-next-line security/detect-object-injection
      (map) => changed[map],
    ),
  };
}

// Adds hires together, as one change, returning their identifiers in the order asked, with the rows
// they touched.
export async function createHires(
  requests: HireRequest[],
): Promise<Saved<Person> & { ids: string[] }> {
  return sendJsonFor(
    "POST",
    "/api/planned-hires",
    { hires: requests },
    savedPeopleAnswerSchema.extend({ ids: z.array(z.string()) }),
  );
}

// Each save but removing a hire answers with the rows it touched, as People now shows them.
export async function updateHire(
  id: string,
  change: HireChange,
): Promise<Saved<Person>> {
  return sendJsonFor("PATCH", hirePath(id), change, savedPeopleAnswerSchema);
}

// Drafts removing a hire, or discards the draft of one only drafted to be added.
export async function deleteHire(id: string): Promise<string | null> {
  return (await sendDeleteFor(hirePath(id), savedSchema)).changeSetId;
}

export async function discardHireDraft(id: string): Promise<Saved<Person>> {
  return sendDeleteFor(`${hirePath(id)}/draft`, savedPeopleAnswerSchema);
}

// Drafts filling a hire, as one change, with a new person or someone already in Fathom.
export async function fillHire(
  id: string,
  fill: HireFill,
): Promise<Saved<Person>> {
  return sendJsonFor(
    "POST",
    `${hirePath(id)}/fill`,
    fill,
    savedPeopleAnswerSchema,
  );
}

// Sends a rejected draft for approval again, unchanged.
export async function resubmitHireDraft(id: string): Promise<Saved<Person>> {
  return sendDeleteFor(
    `${hirePath(id)}/draft/rejection`,
    savedPeopleAnswerSchema,
  );
}
