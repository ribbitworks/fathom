// SPDX-License-Identifier: Apache-2.0

// What the Releases page reads and shows of it: the streams with their added columns, worded with
// the effort conversions and lookups, and the plan's features and activities the tables name.

import type { Show } from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useEffortConversions } from "./effort.ts";
import { useLookupTexts } from "./linkable-reads.ts";
import { recordsAsShown } from "./live-records.ts";
import { livePlanRecords } from "./plan-table.tsx";
import { projectPlanQuery } from "./projects.ts";
import { type PlannedFeatures, plannedFeatures } from "./release-tabs.ts";
import { releaseStreamsQuery } from "./releases.ts";

export function useReleasesShown(show: Show) {
  const query = useQuery(releaseStreamsQuery);
  const releasesRead = query.data?.releaseColumns;
  const schedulesRead = query.data?.scheduleColumns;
  const effort = useEffortConversions(
    releasesRead &&
      schedulesRead && [...releasesRead.fields, ...schedulesRead.fields],
  );
  const { conversions } = effort;
  // Drafts of features move with cycles; those who see only configuration are sent none.
  const plan = useQuery(projectPlanQuery);
  const lookups = useLookupTexts(
    releasesRead &&
      schedulesRead && [...releasesRead.fields, ...schedulesRead.fields],
    show,
    {
      streams: query.data?.streams,
      streamColumns: query.data,
      plan: plan.data,
      conversions,
    },
  );
  // Kept the same while none of them changes, so the tables' rows aren't drawn again.
  const withConversions = useMemo(
    () =>
      releasesRead === undefined || schedulesRead === undefined
        ? undefined
        : {
            releases: { ...releasesRead, conversions, lookups },
            schedules: { ...schedulesRead, conversions, lookups },
          },
    [releasesRead, schedulesRead, conversions, lookups],
  );
  const planned: PlannedFeatures | undefined = useMemo(
    () =>
      plan.data === undefined ? undefined : plannedFeatures(plan.data.features),
    [plan.data],
  );
  const shownActivities = useMemo(
    () =>
      plan.data && recordsAsShown(show, plan.data.activities, livePlanRecords),
    [plan.data, show],
  );
  return { query, plan, effort, withConversions, planned, shownActivities };
}
