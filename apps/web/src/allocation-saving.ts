// SPDX-License-Identifier: Apache-2.0

// Allocating someone to a feature or an activity from Capacity's Allocations: the allocations as a
// change leaves them, shown at once, and saving it as their draft.

import {
  type AllocationChange,
  type Allocations,
  savedSchema,
  withChange,
} from "@fathom/shared";
import { type Refusal, sendJsonFor } from "./api.ts";
import { allocationsQuery } from "./allocation-months.tsx";
import { pendingId } from "./grid-drafts.ts";
import { useSaving } from "./saving.ts";

const sameAllocation = (
  allocation: Allocations["allocations"][number],
  change: AllocationChange,
) =>
  allocation.personId === (change.personId ?? null) &&
  allocation.plannedHireId === (change.plannedHireId ?? null) &&
  allocation.featureId === (change.featureId ?? null) &&
  allocation.activityId === (change.activityId ?? null);

// The allocations as a change leaves them, before the server answers: the person's or planned
// hire's allocation to the work drafted with the change's months, or a new one drafted to be added.
// Work nobody was allocated to isn't listed, so can't be drawn until the next read names it.
export function withAllocationChange(
  data: Allocations,
  change: AllocationChange,
): Allocations {
  const unpublished = { state: "waiting", unpublished: true } as const;
  const found = data.allocations.find((allocation) =>
    sameAllocation(allocation, change),
  );
  if (found === undefined) {
    const workId = change.featureId ?? change.activityId;
    const isListed = [...data.features, ...data.activities].some(
      ({ id }) => id === workId,
    );
    if (!isListed) return data;
    return {
      ...data,
      allocations: [
        ...data.allocations,
        {
          id: pendingId(),
          personId: change.personId ?? null,
          plannedHireId: change.plannedHireId ?? null,
          featureId: change.featureId ?? null,
          activityId: change.activityId ?? null,
          months: {},
          draft: {
            action: "created",
            months: withChange({}, change),
            madeBy: null,
            madeAt: null,
            ...unpublished,
          },
        },
      ],
    };
  }
  const draft = {
    action: found.draft?.action ?? ("changed" as const),
    months: withChange(found.draft?.months ?? found.months, change),
    madeBy: found.draft?.madeBy ?? null,
    madeAt: found.draft?.madeAt ?? null,
    ...unpublished,
  };
  return {
    ...data,
    allocations: data.allocations.map((allocation) =>
      allocation === found ? { ...allocation, draft } : allocation,
    ),
  };
}

const allocationChange = async (change: AllocationChange) =>
  (await sendJsonFor("POST", "/api/allocations/changes", change, savedSchema))
    .changeSetId;

// Saving a change to someone's allocation, shown at once and saved as its draft, with the server's
// refusal of a month shown under its field. Changes to the plan and allocations can't be undone yet,
// so none is offered; the draft is changed or discarded instead.
export function useAllocating(blocked: boolean) {
  const { save } = useSaving<Allocations>({
    queryKey: allocationsQuery.queryKey,
    refreshes: [],
    removed:
      "Someone else has removed this. The allocations have been refreshed.",
    blocked,
  });
  return (
    change: AllocationChange,
    {
      name,
      onRefused,
      onSaved,
      onFailed,
    }: {
      name: string;
      onRefused: (refusal: Refusal) => boolean;
      // Once saved, such as closing the form.
      onSaved: () => void;
      // Once refused or failed, such as letting the form be added again.
      onFailed: () => void;
    },
  ) => {
    save({
      next: (data) => withAllocationChange(data, change),
      save: () => allocationChange(change),
      failure: `Fathom could not allocate ${name}.`,
      onSaved,
      onFailed,
      onRefused,
    });
  };
}
