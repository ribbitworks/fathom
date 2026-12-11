// SPDX-License-Identifier: Apache-2.0

// The plan as a page's view shows it, with the choices its tables offer, kept the same while the plan
// and the view are, so the tables made from them are too.

import type {
  EffortConversions,
  PlanChoices,
  ProjectPlan,
  ReleaseStream,
  Show,
} from "@fathom/shared";
import { useMemo } from "react";
import { useLinkable, useLookupTexts } from "./linkable-reads.ts";
import { planOwnTables } from "./linkable-records.ts";
import { customerFilter } from "./customer-filter.ts";
import { recordsAsShown } from "./live-records.ts";
import { planChoicesAsShown } from "./plan-choices-shown.ts";
import { planRenamings } from "./plan-renamings.ts";
import { livePlanRecords } from "./plan-table.tsx";
import { allMilestones, allPlanColumns, type PlanRecord } from "./projects.ts";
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
  // The records of the tables the plan's Record columns link to that its own choices don't hold, from
  // the reads the page already makes where it can.
  const linked = useLinkable(plan && allPlanColumns(plan).fields, {
    plan,
    streams,
    own: seesActivities ? [...planOwnTables, "activities"] : planOwnTables,
  });
  const steadyView = useSteadyValue(view);
  const { show } = steadyView;
  const lookups = useLookupTexts(plan && allPlanColumns(plan).fields, show, {
    plan,
    picks,
    streams,
    conversions: effort,
  });
  return useMemo(() => {
    if (plan === undefined || picks === undefined) return undefined;
    const renamings = planRenamings(plan, streams);
    const asShown = <Rec extends PlanRecord>(
      records: readonly Rec[],
      view = show,
    ) => recordsAsShown(view, records, livePlanRecords);
    const shownFrom = {
      plan,
      picks,
      streams,
      effort,
      renamings,
      withActivities: seesActivities,
    };
    const choicesIn = (view: Show) => ({
      ...planChoicesAsShown(shownFrom, view),
      linked,
      lookups,
    });
    const live = choicesIn("live");
    const choices = { ...choicesIn(show), live };
    // The records a customer's features are worked out from, as a view shows them. Every customer
    // follows those shown, so the pill still names one the Draft menu leaves out.
    const linksIn = (
      view: Show,
      { projects, proposals, drafted, customerColumns }: typeof live,
    ) => ({
      customers: [...asShown(plan.customers, view), ...plan.customers],
      projects,
      proposals,
      features: asShown(plan.features, view),
      drafted,
      customerColumns,
      effortConversions: effort,
      renamings,
    });
    const customerLinks = {
      ...linksIn(show, choices),
      live: linksIn("live", live),
    };
    return {
      choices,
      customerLinks,
      customerFilter: customerFilter(steadyView, customerLinks),
      milestones: allMilestones(plan),
    };
  }, [
    plan,
    picks,
    streams,
    effort,
    steadyView,
    show,
    seesActivities,
    linked,
    lookups,
  ]);
}
