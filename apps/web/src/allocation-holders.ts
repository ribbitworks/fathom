// SPDX-License-Identifier: Apache-2.0

// Who holds which allocations on Capacity's Allocations: each person's or planned hire's, and whom a
// row allocates.

import type { Allocation, AllocationMonths, Allocations } from "@fathom/shared";
import type { Allocated } from "./allocate-panel.tsx";
import type { HeldAllocation } from "./allocation-deciding.tsx";
import { holderOf, workIdOf } from "./allocation-draft-words.ts";
import { allocatedWork } from "./allocation-rows.ts";
import type { AllocationRow } from "./allocation-rows.ts";

// The months an allocation holds as its draft leaves them, as the server changes them.
const draftedMonths = ({ months, draft }: Allocation): AllocationMonths =>
  draft === undefined ? months : draft.action === "deleted" ? {} : draft.months;

// Each person's or planned hire's allocations, by the work's name as the Draft view shows it, in
// the order the work is named, with the months each holds as drafted.
export function allocationsByPerson(
  named: Allocations,
): Map<string, HeldAllocation[]> {
  const held = new Map<string, Map<string, Allocation>>();
  for (const allocation of named.allocations) {
    const holder = holderOf(allocation);
    const works = held.get(holder) ?? new Map<string, Allocation>();
    works.set(workIdOf(allocation), allocation);
    held.set(holder, works);
  }
  const works = allocatedWork(named);
  return new Map(
    [...held].map(([holder, allocations]) => [
      holder,
      works.flatMap(({ id, name }) => {
        const allocation = allocations.get(id);
        return allocation === undefined
          ? []
          : [
              {
                workId: id,
                name,
                months: draftedMonths(allocation),
                allocation,
              },
            ];
      }),
    ]),
  );
}

// Who a row allocates: its person, or its planned hire, by the name the row shows.
export const allocatedOf = (row: AllocationRow): Allocated => ({
  name: row.madeName ?? row.name,
  ...holderIdOf(row),
});

// A row's person or planned hire, as an allocation names it.
export const holderIdOf = (
  row: Pick<AllocationRow, "plannedHire" | "personId">,
): { personId: string } | { plannedHireId: string } =>
  row.plannedHire === true
    ? { plannedHireId: row.personId }
    : { personId: row.personId };
