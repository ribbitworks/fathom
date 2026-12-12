// SPDX-License-Identifier: Apache-2.0

// The plan's choices as a view shows them, so the records a plan table names follow the view.

import type {
  EffortConversions,
  PlanChoices,
  ProjectPlan,
  ReleaseStream,
  Show,
} from "@fathom/shared";
import { recordsAsShown } from "./live-records.ts";
import type { Renaming } from "./grid-drafts.ts";
import { releaseChanges } from "./plan-renamings.ts";
import { livePlanRecords } from "./plan-table.tsx";
import {
  type PlanRecord,
  type TableChoices,
  tableChoices,
} from "./projects.ts";

export interface PlanShownFrom {
  plan: ProjectPlan;
  picks: PlanChoices;
  streams: readonly ReleaseStream[];
  effort: EffortConversions | undefined;
  renamings: ReadonlyMap<string, Renaming>;
  // Whether to give the activities, which only some roles see.
  withActivities: boolean;
}

// Projects, proposals and activities as the view shows them, so the features they name follow it.
export function planChoicesAsShown(
  { plan, picks, streams, effort, renamings, withActivities }: PlanShownFrom,
  view: Show,
): TableChoices {
  const asShown = <Rec extends PlanRecord>(records: readonly Rec[]) =>
    recordsAsShown(view, records, livePlanRecords);
  return {
    ...tableChoices(plan, picks, streams, effort, view),
    projects: asShown(plan.projects),
    proposals: asShown(plan.proposals),
    featuresShown: asShown(plan.features),
    ...(withActivities ? { activities: asShown(plan.activities) } : {}),
    releaseChanges: releaseChanges(streams, view),
    renamings,
  };
}
