// SPDX-License-Identifier: Apache-2.0

// Answers a change to the plan's records, already saved, with the plan as the page reads it.

import type {
  PlanAddingRequests,
  PlanAnswer,
  RecordType,
} from "@fathom/shared";
import type { FastifyRequest } from "fastify";
import type { ChangeSetId } from "../data/changes.ts";
import type { ProjectAccess } from "../data/plan-access.ts";
import { answerWith } from "./saved-answers.ts";

const heldByPlan: Readonly<Record<keyof PlanAddingRequests, true>> = {
  customer: true,
  project: true,
  proposal: true,
  milestone: true,
  feature: true,
  activity: true,
};

export const isHeldByPlan = (type: RecordType): boolean =>
  Object.hasOwn(heldByPlan, type);

export const planAnswers =
  (projects: Pick<ProjectAccess, "read">) =>
  (request: FastifyRequest, changeSetId: ChangeSetId): Promise<PlanAnswer> =>
    answerWith(request, changeSetId, async () => ({
      plan: await projects.read(request.actor),
    }));
