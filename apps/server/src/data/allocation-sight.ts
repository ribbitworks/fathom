// SPDX-License-Identifier: Apache-2.0

// Which allocations a reader who doesn't see start and end dates is shown, as People shows people:
// only those of someone current today, and a filled hire's in place of its person's until they
// start. Part of the data access layer.

import { allocations, type Reader, readInChunks } from "@fathom/db";
import type { AllocationMonths } from "@fathom/shared";
import { and, inArray, isNotNull } from "drizzle-orm";
import { currentOn, type Employment } from "./people-reads.ts";

// The planned hire whose fill moved an allocation to its person, and the months the hire held.
export interface FilledFrom {
  hireId: string;
  months: AllocationMonths;
}

// How an allocation is shown: as it is, as its filled hire's in its person's place, or not at all.
export type AllocationShown =
  { as: "itself" } | { as: "hire"; filledFrom: FilledFrom } | { as: "nothing" };

// How a reader is shown an allocation of the person given, if any, with the hire a fill moved it
// from, if any. A planned hire's allocation names no person, so is always shown as it is.
export function allocationShown(
  person: Employment | undefined,
  filledFrom: FilledFrom | undefined,
  { today, seesEmployment }: { today: string; seesEmployment: boolean },
): AllocationShown {
  if (seesEmployment || person === undefined || currentOn(person, today)) {
    return { as: "itself" };
  }
  const notStarted = person.startDate !== null && person.startDate > today;
  return notStarted && filledFrom !== undefined
    ? { as: "hire", filledFrom }
    : { as: "nothing" };
}

// The hire each of the allocations given was moved from by a fill, with the months the hire held.
export const readFilledFrom = (
  reader: Reader,
  ids: readonly string[],
): Promise<Map<string, FilledFrom>> =>
  readInChunks(ids, async (chunk) =>
    (
      await reader
        .select({
          id: allocations.id,
          hireId: allocations.filledFromHireId,
          months: allocations.filledFromMonths,
        })
        .from(allocations)
        .where(
          and(
            inArray(allocations.id, chunk),
            isNotNull(allocations.filledFromHireId),
          ),
        )
    ).map(({ id, hireId, months }) => ({
      id,
      // A check keeps the months on every allocation a fill marks.
      value: { hireId: String(hireId), months: months as AllocationMonths },
    })),
  );
