// SPDX-License-Identifier: Apache-2.0

// Schedules, with their cycle patterns and releases: reading and drafting changes to them, and
// discarding or resending the drafts of any of the plan's records. Each change answers with the
// change set it was saved in. The data access layer checks the actor's permissions.

import {
  changeSetIdSchema,
  columnValuesRequestSchema,
  cycleLengthRequestSchema,
  cyclePatternRequestSchema,
  daySchema,
  recordRefIdSchema,
  recordTypeSchema,
  releaseNoteRequestSchema,
  releaseAddingSchema,
  releaseRequestSchema,
  releaseStreamAddingSchema,
  releaseStreamRequestSchema,
  releaseStreamSchema,
  type ReleaseStream,
  releaseStreamsSchema,
  retiredRequestSchema,
  planAnswerSchema,
  type RecordType,
  savedSchema,
  scheduleEndRequestSchema,
} from "@fathom/shared";
import type { FastifyRequest } from "fastify";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Actor } from "../access.ts";
import type { ChangeSetId, RecordAccess, Saved } from "../data/index.ts";
import type { ProjectAccess, ReleaseAccess } from "../data/plan-access.ts";
import { isHeldByPlan, planAnswers } from "./plan-answers.ts";

const created = 201;

const streamResponse = z.object({
  stream: releaseStreamSchema,
  changeSetId: changeSetIdSchema,
});
const streamParams = z.object({ streamId: z.uuid() });
const memberParams = z.object({ streamId: z.uuid(), id: z.uuid() });
const cycleParams = z.object({ streamId: z.uuid(), startsOn: daySchema });
const recordParams = z.object({
  type: recordTypeSchema,
  id: recordRefIdSchema,
});
const saved = { 200: savedSchema };
const draftAnswered = { 200: planAnswerSchema };

export function releaseRoutes(
  releases: ReleaseAccess,
  records: RecordAccess,
  projects: Pick<ProjectAccess, "read">,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const withPlan = planAnswers(projects);
    const draftAnswer = async (
      request: FastifyRequest,
      type: RecordType,
      changeSetId: string | null,
    ) =>
      isHeldByPlan(type) ? withPlan(request, changeSetId) : { changeSetId };

    app.get(
      "/api/release-streams",
      { schema: { response: { 200: releaseStreamsSchema } } },
      async (request) => releases.read(request.actor),
    );

    app.post(
      "/api/release-streams",
      {
        schema: {
          body: releaseStreamAddingSchema,
          response: { [created]: streamResponse },
        },
      },
      async (request, reply) => {
        const { result, changeSetId } = await releases.createStream(
          request.actor,
          request.body,
        );
        return reply.status(created).send({ stream: result, changeSetId });
      },
    );

    app.put(
      "/api/release-streams/:streamId",
      {
        schema: {
          params: streamParams,
          body: releaseStreamRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.updateStream(
          request.actor,
          request.params.streamId,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    app.put(
      "/api/release-streams/:streamId/values",
      {
        schema: {
          params: streamParams,
          body: columnValuesRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.updateStreamValues(
          request.actor,
          request.params.streamId,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    app.put(
      "/api/release-streams/:streamId/retired",
      {
        schema: {
          params: streamParams,
          body: retiredRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.updateStream(
          request.actor,
          request.params.streamId,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    app.put(
      "/api/release-streams/:streamId/ends-on",
      {
        schema: {
          params: streamParams,
          body: scheduleEndRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.setStreamEnd(
          request.actor,
          request.params.streamId,
          request.body.endsOn,
        );
        return { stream: result, changeSetId };
      },
    );

    app.put(
      "/api/release-streams/:streamId/cycles/:startsOn/length",
      {
        schema: {
          params: cycleParams,
          body: cycleLengthRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.changeCycleLength(
          request.actor,
          request.params.streamId,
          request.params.startsOn,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    // Adding, changing, and removing a stream's patterns and releases.
    const memberRoutes = (
      path: string,
      body: { added: z.ZodType; changed: z.ZodType },
      add: (
        actor: Actor,
        streamId: string,
        body: unknown,
      ) => Promise<Saved<ReleaseStream>>,
      update: (
        actor: Actor,
        streamId: string,
        id: string,
        body: unknown,
      ) => Promise<Saved<ReleaseStream>>,
      remove: (
        actor: Actor,
        streamId: string,
        id: string,
      ) => Promise<ChangeSetId>,
    ) => {
      app.post(
        `/api/release-streams/:streamId/${path}`,
        {
          schema: {
            params: streamParams,
            body: body.added,
            response: { [created]: streamResponse },
          },
        },
        async (request, reply) => {
          const { result, changeSetId } = await add(
            request.actor,
            request.params.streamId,
            request.body,
          );
          return reply.status(created).send({ stream: result, changeSetId });
        },
      );
      app.put(
        `/api/release-streams/:streamId/${path}/:id`,
        {
          schema: {
            params: memberParams,
            body: body.changed,
            response: { 200: streamResponse },
          },
        },
        async (request) => {
          const { result, changeSetId } = await update(
            request.actor,
            request.params.streamId,
            request.params.id,
            request.body,
          );
          return { stream: result, changeSetId };
        },
      );
      app.delete(
        `/api/release-streams/:streamId/${path}/:id`,
        { schema: { params: memberParams, response: saved } },
        async (request) => ({
          changeSetId: await remove(
            request.actor,
            request.params.streamId,
            request.params.id,
          ),
        }),
      );
    };
    memberRoutes(
      "patterns",
      { added: cyclePatternRequestSchema, changed: cyclePatternRequestSchema },
      async (actor, streamId, body) =>
        releases.addPattern(actor, streamId, body as never),
      async (actor, streamId, id, body) =>
        releases.updatePattern(actor, streamId, id, body as never),
      async (actor, streamId, id) =>
        releases.deletePattern(actor, streamId, id),
    );
    memberRoutes(
      "releases",
      { added: releaseAddingSchema, changed: releaseRequestSchema },
      async (actor, streamId, body) =>
        releases.addRelease(actor, streamId, body as never),
      async (actor, streamId, id, body) =>
        releases.updateRelease(actor, streamId, id, body as never),
      async (actor, streamId, id) =>
        releases.deleteRelease(actor, streamId, id),
    );

    app.put(
      "/api/release-streams/:streamId/releases/:id/values",
      {
        schema: {
          params: memberParams,
          body: columnValuesRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.updateReleaseValues(
          request.actor,
          request.params.streamId,
          request.params.id,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    app.put(
      "/api/release-streams/:streamId/releases/:id/note",
      {
        schema: {
          params: memberParams,
          body: releaseNoteRequestSchema,
          response: { 200: streamResponse },
        },
      },
      async (request) => {
        const { result, changeSetId } = await releases.updateReleaseNote(
          request.actor,
          request.params.streamId,
          request.params.id,
          request.body,
        );
        return { stream: result, changeSetId };
      },
    );

    // Discarding a record's draft, and sending a rejected one for approval again unchanged.
    app.delete(
      "/api/records/:type/:id/draft",
      { schema: { params: recordParams, response: draftAnswered } },
      async (request) =>
        draftAnswer(
          request,
          request.params.type,
          await records.discardDraft(
            request.actor,
            request.params.type,
            request.params.id,
          ),
        ),
    );
    app.delete(
      "/api/records/:type/:id/draft/rejection",
      { schema: { params: recordParams, response: draftAnswered } },
      async (request) =>
        draftAnswer(
          request,
          request.params.type,
          await records.resubmitDraft(
            request.actor,
            request.params.type,
            request.params.id,
          ),
        ),
    );
    done();
  };
}
