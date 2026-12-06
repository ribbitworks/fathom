// SPDX-License-Identifier: Apache-2.0

// The tables a Record column links to, each with its records and the values table's column a link to
// one is held in, so a table that becomes linkable is added in one place.

import {
  activities,
  customers,
  features,
  featureTeams,
  type fieldValues,
  type linkableTables,
  milestones,
  people,
  plannedHires,
  projects,
  proposals,
  releases,
  releaseStreams,
} from "./schema.ts";

export type LinkableTable = (typeof linkableTables)[number];

export const linkedTableRows = {
  people: { table: people, linked: "linkedPersonId" },
  features: { table: features, linked: "linkedFeatureId" },
  projects: { table: projects, linked: "linkedProjectId" },
  proposals: { table: proposals, linked: "linkedProposalId" },
  customers: { table: customers, linked: "linkedCustomerId" },
  milestones: { table: milestones, linked: "linkedMilestoneId" },
  releases: { table: releases, linked: "linkedReleaseId" },
  // A schedule is a release stream.
  schedules: { table: releaseStreams, linked: "linkedReleaseStreamId" },
  feature_teams: { table: featureTeams, linked: "linkedFeatureTeamId" },
  activities: { table: activities, linked: "linkedActivityId" },
  planned_hires: { table: plannedHires, linked: "linkedPlannedHireId" },
} as const satisfies Record<
  LinkableTable,
  { table: object; linked: keyof typeof fieldValues }
>;
