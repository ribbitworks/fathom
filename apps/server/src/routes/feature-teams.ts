// SPDX-License-Identifier: Apache-2.0

// Feature teams: reading them, for everyone who sees feature teams, and drafting teams added,
// changed, and removed, and the teams someone is on changed, discarding drafts, sending rejected
// ones for approval again, and setting a team's colour. Approving and rejecting drafts is in
// drafts.ts. The data access layer checks the actor's permissions.

import {
  dayQuerySchema,
  featureTeamChangeSchema,
  featureTeamColourSchema,
  featureTeamRequestSchema,
  featureTeamsSchema,
  memberTeamsChangeSchema,
  monthRangeQuerySchema,
  savedFeatureTeamsSchema,
  savedSchema,
  teamMonthsSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { FeatureTeamAccess } from "../data/people-access.ts";

const created = 201;
const noContent = 204;
const teamParams = z.object({ teamId: z.uuid() });
const memberParams = z.object({ personId: z.uuid() });
const saved = { 200: savedSchema };
const savedTeams = { 200: savedFeatureTeamsSchema };

export function featureTeamRoutes(
  teams: FeatureTeamAccess,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/feature-teams",
      {
        schema: {
          querystring: dayQuerySchema,
          response: { 200: featureTeamsSchema },
        },
      },
      async (request) => teams.read(request.actor, request.query.on),
    );

    app.get(
      "/api/feature-teams/months",
      {
        schema: {
          querystring: monthRangeQuerySchema,
          response: { 200: teamMonthsSchema },
        },
      },
      async (request) => teams.readMonths(request.actor, request.query),
    );

    app.post(
      "/api/feature-teams",
      {
        schema: {
          body: featureTeamRequestSchema,
          response: {
            [created]: savedFeatureTeamsSchema.extend({ id: z.string() }),
          },
        },
      },
      async (request, reply) => {
        const { result, changeSetId } = await teams.create(
          request.actor,
          request.body,
        );
        return reply.status(created).send({
          id: result,
          ...(await teams.savedRows(request.actor, changeSetId, [result])),
        });
      },
    );

    app.patch(
      "/api/feature-teams/:teamId",
      {
        schema: {
          params: teamParams,
          body: featureTeamChangeSchema,
          response: savedTeams,
        },
      },
      async (request) =>
        teams.savedRows(
          request.actor,
          await teams.update(
            request.actor,
            request.params.teamId,
            request.body,
          ),
          [request.params.teamId],
        ),
    );

    // Changes the teams someone is on from a day, as a month of the monthly grid does.
    app.patch(
      "/api/feature-teams/members/:personId",
      {
        schema: {
          params: memberParams,
          body: memberTeamsChangeSchema,
          response: savedTeams,
        },
      },
      async (request) =>
        teams.savedRows(
          request.actor,
          await teams.changeMemberTeams(
            request.actor,
            request.params.personId,
            request.body,
          ),
          [],
        ),
    );

    app.delete(
      "/api/feature-teams/:teamId",
      { schema: { params: teamParams, response: saved } },
      async (request) => ({
        changeSetId: await teams.delete(request.actor, request.params.teamId),
      }),
    );

    app.delete(
      "/api/feature-teams/:teamId/draft",
      { schema: { params: teamParams, response: savedTeams } },
      async (request) =>
        teams.savedRows(
          request.actor,
          await teams.discardDraft(request.actor, request.params.teamId),
          [request.params.teamId],
        ),
    );

    // Sends a rejected draft for approval again, unchanged.
    app.delete(
      "/api/feature-teams/:teamId/draft/rejection",
      { schema: { params: teamParams, response: savedTeams } },
      async (request) =>
        teams.savedRows(
          request.actor,
          await teams.resubmitDraft(request.actor, request.params.teamId),
          [request.params.teamId],
        ),
    );

    app.put(
      "/api/feature-teams/:teamId/colour",
      { schema: { params: teamParams, body: featureTeamColourSchema } },
      async (request, reply) => {
        await teams.setColour(
          request.actor,
          request.params.teamId,
          request.body.colour,
        );
        return reply.status(noContent).send();
      },
    );

    done();
  };
}
