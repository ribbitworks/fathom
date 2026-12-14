// SPDX-License-Identifier: Apache-2.0

// What the Drafts page reads, as everyone else sees it: each record the user changed privately over a
// published draft, as that draft makes it, so the page lists that draft beside the change.

import type {
  Allocations,
  PlanColumns,
  ProjectPlan,
  ReleaseStreams,
} from "@fathom/shared";
import { asEveryoneSees } from "./allocation-rows.ts";
import type { DraftReads } from "./draft-entries.ts";
import { asShared, listAsShared, streamAsShared } from "./published-drafts.ts";

const columnsAsShared = (columns: PlanColumns): PlanColumns => ({
  ...columns,
  fields: columns.fields.map(asShared),
});

const releasesAsShared = (releases: ReleaseStreams): ReleaseStreams => ({
  ...releases,
  streams: releases.streams.map(streamAsShared),
  releaseColumns: columnsAsShared(releases.releaseColumns),
  scheduleColumns: columnsAsShared(releases.scheduleColumns),
});

const planAsShared = (plan: ProjectPlan): ProjectPlan => ({
  ...plan,
  customers: plan.customers.map(asShared),
  customerColumns: columnsAsShared(plan.customerColumns),
  projects: plan.projects.map((project) => ({
    ...asShared(project),
    milestones: project.milestones.map(asShared),
  })),
  projectColumns: columnsAsShared(plan.projectColumns),
  milestoneColumns: columnsAsShared(plan.milestoneColumns),
  proposals: plan.proposals.map(asShared),
  proposalColumns: columnsAsShared(plan.proposalColumns),
  features: plan.features.map(asShared),
  featureColumns: columnsAsShared(plan.featureColumns),
  activities: plan.activities.map(asShared),
  activityColumns: columnsAsShared(plan.activityColumns),
});

const allocationsAsShared = (allocations: Allocations): Allocations => ({
  ...allocations,
  allocations: allocations.allocations.map(asEveryoneSees),
});

// Everything read, each record the user changed privately over a published draft as that draft
// makes it.
// Each read is named, so one added holding drafts must be mapped here too.
export const readsAsShared = (read: DraftReads): DraftReads => ({
  choices: read.choices,
  chartPeople: read.chartPeople,
  approves: read.approves,
  permissions: read.permissions,
  people: read.people && {
    ...read.people,
    people: read.people.people.map(asShared),
    fields: read.people.fields.map(asShared),
  },
  lists: read.lists?.map(listAsShared),
  releases: read.releases && releasesAsShared(read.releases),
  plan: read.plan && planAsShared(read.plan),
  settings: read.settings && asShared(read.settings),
  teams: read.teams?.map(asShared),
  allocations: read.allocations && allocationsAsShared(read.allocations),
});
