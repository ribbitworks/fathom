// SPDX-License-Identifier: Apache-2.0

// The plan as a page's view shows it, with the choices its tables offer, kept the same while the plan
// and the view are, so the tables made from them are too.

import type {
  EffortConversions,
  PlanChoices,
  ProjectPlan,
  ReleaseStream,
} from "@fathom/shared";
import { useMemo } from "react";
import { customerFilter } from "./customer-filter.ts";
import { recordsAsShown } from "./live-records.ts";
import { livePlanRecords } from "./plan-table.tsx";
import { allMilestones, type PlanRecord, tableChoices } from "./projects.ts";
import { useSteadyValue } from "./steady.ts";
import type { View } from "./table-view.ts";

export type PlanShown = NonNullable<ReturnType<typeof usePlanShown>>;

export function usePlanShown({
  plan,
  picks,
  streams,
  effort,
  view,
  seesActivities,
}: {
  plan: ProjectPlan | undefined;
  picks: PlanChoices | undefined;
  streams: readonly ReleaseStream[];
  effort: EffortConversions | undefined;
  view: View;
  // Whether the page shows its records' activities to this role.
  seesActivities: boolean;
}) {
  const steadyView = useSteadyValue(view);
  const { show } = steadyView;
  return useMemo(() => {
    if (plan === undefined || picks === undefined) return undefined;
    const asShown = <Rec extends PlanRecord>(records: readonly Rec[]) =>
      recordsAsShown(show, records, livePlanRecords);
    // Projects and proposals as the view shows them, so the features they name follow the view.
    const choices = {
      ...tableChoices(plan, picks, streams, effort),
      projects: asShown(plan.projects),
      proposals: asShown(plan.proposals),
      ...(seesActivities ? { activities: asShown(plan.activities) } : {}),
    };
    // The records a customer's features are worked out from, as the view shows them. Every
    // customer follows those shown, so the pill still names one the Draft menu leaves out.
    const customerLinks = {
      customers: [...asShown(plan.customers), ...plan.customers],
      projects: choices.projects,
      proposals: choices.proposals,
      features: asShown(plan.features),
      drafted: choices.drafted,
      customerColumns: choices.customerColumns,
      effortConversions: effort,
    };
    // Every project, whatever the view, as each names its milestones.
    const milestoneLinks = { ...choices, projects: plan.projects };
    return {
      choices,
      customerLinks,
      milestoneLinks,
      customerFilter: customerFilter(steadyView, customerLinks),
      milestones: allMilestones(plan),
    };
  }, [plan, picks, streams, effort, steadyView, show, seesActivities]);
}
