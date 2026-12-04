// SPDX-License-Identifier: Apache-2.0

// The routes drafting activities, of releases and projects alike, which are read with the plan, and
// setting an activity's colour. The data access layer checks the actor's permissions.

import {
  activityRequestSchema,
  addedPlanSchema,
  addedRecordsSchema,
  planAnswerSchema,
  savedPlanSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ActivityAccess, ProjectAccess } from "../data/plan-access.ts";
import { colourRoute } from "./colour-route.ts";
import { planAnswers } from "./plan-answers.ts";

const created = 201;
const idParams = z.object({ id: z.uuid() });

export function activityRoutes(
  activities: ActivityAccess,
  projects: Pick<ProjectAccess, "read">,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const answered = planAnswers(projects);

    app.post(
      "/api/activities",
      {
        schema: {
          body: addedRecordsSchema(activityRequestSchema),
          response: { [created]: addedPlanSchema },
        },
      },
      async (request, reply) => {
        const { result, ids, changeSetId } = await activities.add(
          request.actor,
          request.body.records,
        );
        return reply.status(created).send({ plan: result, ids, changeSetId });
      },
    );
    app.put(
      "/api/activities/:id",
      {
        schema: {
          params: idParams,
          body: activityRequestSchema,
          response: { 200: savedPlanSchema },
        },
      },
      async (request) => {
        const { result, changeSetId } = await activities.change(
          request.actor,
          request.params.id,
          request.body,
        );
        return { plan: result, changeSetId };
      },
    );
    colourRoute(app, "/api/activities", async (...asked) =>
      activities.setColour(...asked),
    );
    app.delete(
      "/api/activities/:id",
      { schema: { params: idParams, response: { 200: planAnswerSchema } } },
      async (request) =>
        answered(
          request,
          await activities.remove(request.actor, request.params.id),
        ),
    );
    done();
  };
}
