// SPDX-License-Identifier: Apache-2.0

// Discussions on records and their messages. The data access layer checks who reads each
// discussion.

import {
  type DiscussedKind,
  discussedKindSchema,
  discussionSchema,
  messageCountsSchema,
  messageRequestSchema,
  postedSchema,
  readUpToSchema,
  savedSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { noDiscussion, type Subject } from "../data/discussion-access.ts";
import { type DiscussionAccess, type PageAt } from "../data/discussions.ts";
import { BadRequestError, NotFoundError } from "../errors.ts";
import { addressPart, fromFathom } from "./request-checks.ts";

const created = 201;
const noContent = 204;

const part = addressPart;
const kindParams = z.object({ kind: part });
const subjectParams = kindParams.extend({ id: part });
const messageParams = z.object({ id: part });
const pageQuery = z.object({
  before: part.optional(),
  at: part.optional(),
});

function kindOf(params: { kind: string }): DiscussedKind {
  const kind = discussedKindSchema.safeParse(params.kind);
  if (!kind.success) throw new NotFoundError(noDiscussion);
  return kind.data;
}

const subjectOf = (params: { kind: string; id: string }): Subject => ({
  kind: kindOf(params),
  id: params.id,
});

function pageAt(query: {
  before?: string | undefined;
  at?: string | undefined;
}): PageAt {
  if (query.before !== undefined && query.at !== undefined) {
    throw new BadRequestError("Ask for messages before one or around one.");
  }
  if (query.before !== undefined) return { before: query.before };
  if (query.at !== undefined) return { at: query.at };
  return undefined;
}

export function discussionRoutes(
  discussions: DiscussionAccess,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/discussions/counts/:kind",
      {
        schema: {
          params: kindParams,
          response: { 200: messageCountsSchema },
        },
      },
      async (request) =>
        discussions.counts(request.actor, kindOf(request.params)),
    );
    app.get(
      "/api/discussions/:kind/:id",
      {
        schema: {
          params: subjectParams,
          querystring: pageQuery,
          response: { 200: discussionSchema },
        },
      },
      async (request) => {
        // Another site's page can't make a reader read a discussion, adding to the access history.
        if (!fromFathom(request)) throw new NotFoundError(noDiscussion);
        return discussions.read(
          request.actor,
          subjectOf(request.params),
          pageAt(request.query),
        );
      },
    );
    app.post(
      "/api/discussions/:kind/:id/messages",
      {
        schema: {
          params: subjectParams,
          body: messageRequestSchema,
          response: { [created]: postedSchema },
        },
      },
      async (request, reply) =>
        reply
          .code(created)
          .send(
            await discussions.post(
              request.actor,
              subjectOf(request.params),
              request.body.body,
            ),
          ),
    );
    app.patch(
      "/api/messages/:id",
      {
        schema: {
          params: messageParams,
          body: messageRequestSchema,
          response: { 200: savedSchema },
        },
      },
      async (request) => ({
        changeSetId: await discussions.edit(
          request.actor,
          request.params.id,
          request.body.body,
        ),
      }),
    );
    app.delete(
      "/api/messages/:id",
      {
        schema: { params: messageParams, response: { 200: savedSchema } },
      },
      async (request) => ({
        changeSetId: await discussions.remove(request.actor, request.params.id),
      }),
    );
    app.put(
      "/api/discussions/:kind/:id/read",
      { schema: { params: subjectParams, body: readUpToSchema } },
      async (request, reply) => {
        await discussions.markRead(
          request.actor,
          subjectOf(request.params),
          request.body.messageId,
        );
        return reply.code(noContent).send();
      },
    );
    done();
  };
}
