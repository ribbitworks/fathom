// SPDX-License-Identifier: Apache-2.0

// The labels of the plan's built-in columns, shared so its tables, the change history and the
// calculations name them alike.

export const planColumnNames = {
  name: "Name",
  ownerId: "Owner",
  customerIds: "Customers",
  projectIds: "Projects",
  proposalIds: "Proposals",
  featureIds: "Features",
  link: "Link",
  statusId: "Status",
  projectId: "Project",
  releaseId: "Release",
  date: "Due",
  customerDelivery: "Customer delivery",
  estimateHours: "Effort",
  priorityId: "Priority",
  sizeId: "Size",
  riskId: "Risk",
  startMonth: "Start",
  neededBy: "Needed by",
  description: "Description",
  note: "Notes",
  startCycle: "Start cycle",
  targetCycle: "Target cycle",
  featureTeamId: "Feature team",
} as const;
