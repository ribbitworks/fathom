// SPDX-License-Identifier: Apache-2.0

// Each of the plan pages' tables, with what it's made from, so a page keeps it the same until that
// changes.

import type {
  Activity,
  Customer,
  Feature,
  Milestone,
  Project,
  Proposal,
} from "@fathom/shared";
import {
  type ActivitiesOf,
  activitiesShowOn,
  projectActivityFields,
} from "./activity-list.tsx";
import { activityTable } from "./activity-table.tsx";
import { type FeatureEdits, featureTable } from "./feature-table.tsx";
import type { PlanShown } from "./plan-page-shown.ts";
import {
  customerTable,
  milestoneTable,
  projectTable,
  proposalTable,
} from "./project-grids.tsx";

type Choices = PlanShown["choices"];

type Opens<Rec> = (record: Rec) => void;

export const makingFeatures = (
  choices: Choices,
  {
    editsCommitments,
    editsFeatureTeams,
    coloursFeatures,
  }: Required<FeatureEdits>,
  board: boolean,
  handlers: { onOpen: Opens<Feature> },
) => ({
  make: (latest: typeof handlers) =>
    featureTable(choices, {
      ...latest,
      editsCommitments,
      editsFeatureTeams,
      coloursFeatures,
      board,
    }),
  handlers,
  from: [choices, editsCommitments, editsFeatureTeams, coloursFeatures, board],
});

export const makingActivities = (
  choices: Choices,
  editsFeatureTeams: boolean,
  handlers: { onOpen: Opens<Activity> },
) => ({
  make: (latest: typeof handlers) =>
    activityTable(choices, { ...latest, editsFeatureTeams }),
  handlers,
  from: [choices, editsFeatureTeams],
});

export const makingCustomers = (
  links: PlanShown["customerLinks"],
  seesFeatures: boolean,
  handlers: {
    onOpen: Opens<Customer>;
    onFeatures: Opens<Customer> | undefined;
  },
) => ({
  make: (latest: typeof handlers) =>
    customerTable(links, { seesFeatures, ...latest }),
  handlers,
  from: [links, seesFeatures],
});

export const makingProposals = (
  choices: Choices,
  handlers: { onOpen: Opens<Proposal>; onFeatures: Opens<Proposal> },
) => ({
  make: (latest: typeof handlers) => proposalTable(choices, latest),
  handlers,
  from: [choices],
});

export const makingMilestones = (
  choices: Choices,
  filteredTo: string | undefined,
  handlers: {
    onProject: Opens<Milestone>;
    onFiles: NonNullable<ReturnType<typeof milestoneTable>["showFiles"]>;
  },
) => ({
  make: ({ onProject, onFiles }: typeof handlers) =>
    milestoneTable(choices, filteredTo, onFiles, onProject),
  handlers,
  from: [choices, filteredTo],
});

export const makingProjects = (
  choices: Choices,
  handlers: {
    onOpen: Opens<Project>;
    onMilestones: Opens<Project>;
    onFeatures: Opens<Project>;
    // For a role that sees activities, as the choices hold them.
    showAll: ActivitiesOf["showAll"] | undefined;
  },
) => ({
  make: ({ showAll, ...latest }: typeof handlers) =>
    projectTable(choices, {
      ...latest,
      showOn:
        showAll &&
        ((project) =>
          activitiesShowOn(
            {
              ...projectActivityFields,
              activities: choices.activities as readonly Activity[],
              of: { showAll },
            },
            project,
          )),
    }),
  handlers,
  from: [choices],
});
