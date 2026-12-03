// SPDX-License-Identifier: Apache-2.0

// Answers a change to the plan's records, already saved, with the plan as the page reads it.

import type {
  PlanAddingRequests,
  PlanAnswer,
  RecordType,
} from "@fathom/shared";
import type { FastifyRequest } from "fastify";
import type { ProjectAccess } from "../data/plan-access.ts";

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

// Left without the plan when it can't be read, since the change is saved all the same; the page then
// reads it again.
export const planAnswers =
  (projects: Pick<ProjectAccess, "read">) =>
  async (
    { actor, log }: FastifyRequest,
    changeSetId: string | null,
  ): Promise<PlanAnswer> => {
    try {
      return { plan: await projects.read(actor), changeSetId };
    } catch (error) {
      log.error({ err: error }, "Plan not read after a change");
      return { changeSetId };
    }
  };
