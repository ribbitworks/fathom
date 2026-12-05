// SPDX-License-Identifier: Apache-2.0

// Discussions on records: reading a page of one, posting to it, marking it read, and counting a
// kind's messages. The data access layer checks who reads each discussion.

import {
  type DiscussedKind,
  discussedKindSchema,
  discussionSchema,
  messageCountsSchema,
  messageRequestSchema,
  readUpToSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  type DiscussionAccess,
  noDiscussion,
  type PageAt,
  type Subject,
} from "../data/discussions.ts";
import { BadRequestError, NotFoundError } from "../errors.ts";
import { addressPart, fromFathom } from "./request-checks.ts";

const created = 201;
const noContent = 204;

const part = addressPart;
const kindParams = z.object({ kind: part });
const subjectParams = kindParams.extend({ id: part });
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
    throw new BadRequestError("Ask for messages before one or around one");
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
          response: { [created]: discussionSchema },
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
