// SPDX-License-Identifier: Apache-2.0

// The reads a draft may be in, read again once drafts are decided, discarded or published.

import { type DraftKind, draftKeyParts } from "@fathom/shared";
import type { QueryKey } from "@tanstack/react-query";
import { allocationsQuery } from "./allocation-months.tsx";
import { effortConversionsQuery } from "./effort.ts";
import { featureTeamsQuery } from "./feature-teams.ts";
import { listsQuery } from "./lists.ts";
import { orgChartQuery } from "./org-chart.ts";
import { peopleQuery } from "./people.ts";
import { planningSettingsQuery } from "./planning-settings.ts";
import { planChoicesQuery, projectPlanQuery } from "./projects.ts";
import { releaseStreamsQuery } from "./releases.ts";

const changeHistory: QueryKey = ["changes"];

// Every read a decided or discarded draft may be in, on every day each is read for.
export const draftedReads: readonly QueryKey[] = [
  peopleQuery.queryKey,
  listsQuery.queryKey,
  projectPlanQuery.queryKey,
  planChoicesQuery.queryKey,
  releaseStreamsQuery.queryKey,
  featureTeamsQuery.queryKey,
  orgChartQuery.queryKey,
  changeHistory,
  planningSettingsQuery.queryKey,
  effortConversionsQuery.queryKey,
  allocationsQuery.queryKey,
];

// The reads besides the change history a draft of each kind may be in, by its record or by the
// records naming it. A change to a list or column may be in any of them.
const people = [
  peopleQuery,
  orgChartQuery,
  featureTeamsQuery,
  planChoicesQuery,
  allocationsQuery,
];
const plan = [
  projectPlanQuery,
  planChoicesQuery,
  releaseStreamsQuery,
  allocationsQuery,
];
const readsOfKind: Partial<
  Record<DraftKind, readonly { queryKey: QueryKey }[]>
> = {
  person: people,
  "planned-hire": people,
  "feature-team": [...people, projectPlanQuery],
  "release-stream": plan,
  "cycle-pattern": plan,
  release: plan,
  customer: plan,
  proposal: plan,
  project: plan,
  milestone: plan,
  feature: plan,
  activity: plan,
  allocation: [allocationsQuery],
  "planning-settings": [
    planningSettingsQuery,
    effortConversionsQuery,
    projectPlanQuery,
    allocationsQuery,
  ],
};

// Reads that name records or are worked out from them, whatever their kind, so any change may be in
// them; those not on the page are only marked to be read again.
const touchedByAny: readonly QueryKey[] = [
  changeHistory,
  ["record-name"],
  ["records-to-link"],
  ["team-months"],
  ["private-pages"],
];

// The reads the changes with these keys may be in, each once: for a kind not named above, every
// drafted read.
export function readsTouched(keys: readonly string[]): QueryKey[] {
  const touched = new Set(touchedByAny);
  for (const key of keys) {
    const reads = readsOfKind[draftKeyParts(key).kind as DraftKind];
    for (const queryKey of reads?.map((read) => read.queryKey) ??
      draftedReads) {
      touched.add(queryKey);
    }
  }
  return [...touched];
}
