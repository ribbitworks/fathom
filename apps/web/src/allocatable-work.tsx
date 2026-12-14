// SPDX-License-Identifier: Apache-2.0

// The features and activities to allocate to on Capacity's Allocations, read beside the grid, so the
// grid is drawn without waiting for them and isn't drawn again when they arrive: for New allocation,
// Change, and an allocation's details.

import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, type ReactNode, useMemo } from "react";
import {
  NewAllocationPanel,
  type WorkOption,
  type WorkRead,
  workOptions,
} from "./allocate-panel.tsx";
import type { LineChoice } from "./month-lines-editor.tsx";
import { planChoicesQuery, projectPlanQuery } from "./projects.ts";
import { releaseStreamsQuery } from "./releases.ts";

// The features and activities those who allocate may allocate to, as read; read for no one else.
function useAllocatableWork(allocates: boolean): WorkRead {
  const planRead = useQuery({ ...projectPlanQuery, enabled: allocates });
  const choicesRead = useQuery({ ...planChoicesQuery, enabled: allocates });
  const streamsRead = useQuery({ ...releaseStreamsQuery, enabled: allocates });
  const failed = planRead.isError || choicesRead.isError || streamsRead.isError;
  return useMemo(() => {
    const plan = planRead.data;
    const choices = choicesRead.data;
    const streams = streamsRead.data;
    if (failed) return "failed";
    return plan === undefined || choices === undefined || streams === undefined
      ? "loading"
      : workOptions({
          features: plan.features,
          activities: plan.activities,
          featureTeams: choices.featureTeams,
          owners: [
            ...streams.streams.flatMap((stream) => stream.releases),
            ...plan.projects,
          ],
        });
  }, [planRead.data, choicesRead.data, streamsRead.data, failed]);
}

// A feature or activity the empty line of someone's month finds, by its name or its team.
export interface WorkChoice extends LineChoice {
  activity: boolean;
}

// The work to allocate to, as a month's editor offers it; none while it's read.
export function useWorkChoices(): readonly WorkChoice[] {
  const works = useAllocatableWork(true);
  return useMemo(
    () =>
      typeof works === "string"
        ? []
        : works.map(({ value, label, description, group, kind }) => ({
            value,
            label,
            description,
            group,
            activity: kind === "activityId",
          })),
    [works],
  );
}

// Reads the work to allocate to beside the grid, so the grid is drawn without waiting for it and
// isn't drawn again when it arrives.
export function ReadsAllocatableWork({ allocates }: { allocates: boolean }) {
  useAllocatableWork(allocates);
  return null;
}

// New allocation with the work as it's read now, so a refetch reaches the open form without
// drawing the grid again.
export function AllocationPanel(
  props: Omit<ComponentProps<typeof NewAllocationPanel>, "works">,
) {
  return <NewAllocationPanel {...props} works={useAllocatableWork(true)} />;
}

// The work an allocation is to, as those who allocate may allocate to it, read beside the grid as
// New allocation reads it, or none while it's read or for work it can't be allocated to.
export function OfferedWork({
  workId,
  children,
}: {
  workId: string;
  children: (offered: WorkOption | undefined) => ReactNode;
}) {
  const works = useAllocatableWork(true);
  return children(
    typeof works === "string"
      ? undefined
      : works.find(({ value }) => value === workId),
  );
}
