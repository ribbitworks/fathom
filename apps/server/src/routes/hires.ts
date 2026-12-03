// SPDX-License-Identifier: Apache-2.0

// Planned hires: reading those the user may see, and drafting hires added, changed, moved between
// states, filled, and removed, discarding drafts, and sending rejected ones for approval again.
// Approving and rejecting drafts is in drafts.ts. The data access layer checks the actor's
// permissions.

import {
  hireChangeSchema,
  hireFillSchema,
  hiresRequestSchema,
  hiresSchema,
  savedPeopleAnswerSchema,
  savedSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { HireAccess } from "../data/people-access.ts";
import { rowsAnswers } from "./saved-answers.ts";

const created = 201;
const hireParams = z.object({ hireId: z.uuid() });
const saved = { 200: savedSchema };
const savedPeople = { 200: savedPeopleAnswerSchema };

export function hireRoutes(hires: HireAccess): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const withRows = rowsAnswers(hires);

    app.get(
      "/api/planned-hires",
      { schema: { response: { 200: hiresSchema } } },
      async (request) => hires.read(request.actor),
    );

    app.post(
      "/api/planned-hires",
      {
        schema: {
          body: hiresRequestSchema,
          response: {
            [created]: savedPeopleAnswerSchema.extend({
              ids: z.array(z.string()),
            }),
          },
        },
      },
      async (request, reply) => {
        const { result, changeSetId } = await hires.create(
          request.actor,
          request.body.hires,
        );
        return reply.status(created).send({
          ids: result,
          ...(await withRows(request, changeSetId, result)),
        });
      },
    );

    app.patch(
      "/api/planned-hires/:hireId",
      {
        schema: {
          params: hireParams,
          body: hireChangeSchema,
          response: savedPeople,
        },
      },
      async (request) =>
        withRows(
          request,
          await hires.update(
            request.actor,
            request.params.hireId,
            request.body,
          ),
          [request.params.hireId],
        ),
    );

    app.delete(
      "/api/planned-hires/:hireId",
      { schema: { params: hireParams, response: saved } },
      async (request) => ({
        changeSetId: await hires.delete(request.actor, request.params.hireId),
      }),
    );

    app.delete(
      "/api/planned-hires/:hireId/draft",
      { schema: { params: hireParams, response: savedPeople } },
      async (request) =>
        withRows(
          request,
          await hires.discardDraft(request.actor, request.params.hireId),
          [request.params.hireId],
        ),
    );

    app.post(
      "/api/planned-hires/:hireId/fill",
      {
        schema: {
          params: hireParams,
          body: hireFillSchema,
          response: savedPeople,
        },
      },
      async (request) =>
        withRows(
          request,
          await hires.fill(request.actor, request.params.hireId, request.body),
          [request.params.hireId],
        ),
    );

    // Sends a rejected draft for approval again, unchanged.
    app.delete(
      "/api/planned-hires/:hireId/draft/rejection",
      { schema: { params: hireParams, response: savedPeople } },
      async (request) =>
        withRows(
          request,
          await hires.resubmitDraft(request.actor, request.params.hireId),
          [request.params.hireId],
        ),
    );

    done();
  };
}
