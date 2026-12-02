// SPDX-License-Identifier: Apache-2.0

// An allocation's draft in words, the same in a row's menu on Capacity's Allocations and on the
// Drafts page: whose it is and on what work, and what it makes of the allocation's months.

import type {
  Allocation,
  AllocationDraft,
  Allocations,
  PaletteColour,
} from "@fathom/shared";
import { allocationRuns, runPhrase } from "./allocation-details.tsx";
import { type AllocatedWork, allocatedWork } from "./allocation-rows.ts";
import type { Phrase } from "./phrase.tsx";

// What an allocation's draft makes of it: its work, after its colour, then its months as drafted,
// such as "Checkout 25% from Mar 2027 to Apr 2027", or "taken off".
export function draftedWorkPhrase({
  name,
  colour,
  draft,
}: {
  name: string;
  colour: PaletteColour | null;
  draft: Pick<AllocationDraft, "action" | "months">;
}): Phrase {
  const runs = draft.action === "deleted" ? [] : allocationRuns(draft.months);
  return [
    { strong: name, colour },
    ...(runs.length === 0
      ? [" taken off"]
      : runs.flatMap((run, index) => [
          index === 0 ? " " : "; ",
          ...runPhrase(run),
        ])),
  ];
}

// An allocation as a draft names it: its person on its work, such as "Casey Fictional on Checkout",
// or its work alone where the reader doesn't know whose it is.
export const allocationSubject = (person: string | undefined, work: string) =>
  person === undefined ? work : `${person} on ${work}`;

// Whom an allocation is for: its person, or its planned hire.
export const holderOf = (allocation: Allocation) =>
  String(allocation.personId ?? allocation.plannedHireId);

export type DraftedAllocation = Allocation & { draft: AllocationDraft };

// Each drafted allocation, with its name and what its draft makes of it, for the Drafts page.
export function draftedAllocations(
  allocations: Allocations,
  // The name of whoever an allocation is for, by their person's or planned hire's ID.
  nameOf: (holder: string) => string | undefined,
): { allocation: DraftedAllocation; name: string; details: Phrase }[] {
  const works = new Map(
    allocatedWork(allocations).map((work) => [work.id, work]),
  );
  return allocations.allocations.flatMap((allocation) => {
    const { draft } = allocation;
    if (draft === undefined) return [];
    // Every allocation names work the allocations list.
    const work = works.get(
      String(allocation.featureId ?? allocation.activityId),
    ) as AllocatedWork;
    return [
      {
        allocation: { ...allocation, draft },
        name: allocationSubject(nameOf(holderOf(allocation)), work.name),
        details: draftedWorkPhrase({ ...work, draft }),
      },
    ];
  });
}
