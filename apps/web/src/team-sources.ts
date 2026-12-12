// SPDX-License-Identifier: Apache-2.0

// What a page off the plan works its team sizes and end dates out with, read only while it has one.

import { type Field, isTeamCalculatedType } from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ApiError, forbidden, freshFor } from "./api.ts";
import { useHeldUntilDrawn } from "./drawn-tables.ts";
import { planChoicesQuery, teamSourcesOf } from "./projects.ts";
import { releaseStreamsQuery } from "./releases.ts";

const failed = (error: Error | null) =>
  error !== null && !(error instanceof ApiError && error.status === forbidden);

// The planning settings, which the plan's choices carry only to a reader who sees them, and the
// schedules. Without them, as for a role refused either, the page shows no team size or end date,
// as the plan's tables don't. Any other failure is one the page says it couldn't load, until its
// table is drawn.
export function useTeamSources(
  fields: readonly Pick<Field, "type">[] | undefined,
): {
  team: ReturnType<typeof teamSourcesOf>;
  loading: boolean;
  failed: boolean;
  retry: () => void;
} {
  const needed =
    fields?.some(({ type }) => isTeamCalculatedType(type)) === true;
  const choices = useQuery({
    ...planChoicesQuery,
    enabled: needed,
    staleTime: freshFor,
  });
  const streams = useQuery({
    ...releaseStreamsQuery,
    enabled: needed,
    staleTime: freshFor,
  });
  const reads = [choices, streams];
  const holdsUp = useHeldUntilDrawn(
    fields,
    "",
    needed && reads.some(({ data }) => data === undefined),
  );
  const settings = choices.data?.teamSize;
  const shown = streams.data?.streams;
  const team = useMemo(
    () =>
      teamSourcesOf({
        ...(settings !== undefined && { teamSize: settings }),
        ...(shown !== undefined && { streams: shown }),
      }),
    [settings, shown],
  );
  return {
    team,
    loading: holdsUp && reads.some(({ isPending }) => isPending),
    failed: holdsUp && reads.some(({ error }) => failed(error)),
    retry: () => {
      for (const read of reads) if (failed(read.error)) void read.refetch();
    },
  };
}
