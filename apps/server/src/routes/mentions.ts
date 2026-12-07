// SPDX-License-Identifier: Apache-2.0

// Mentions of accounts in messages: the accounts a discussion may mention and the names of those its
// messages mention, and the account's own mentions and how many are new. The data access layer
// checks who reads each discussion.

import {
  discussedKindSchema,
  mentionableSchema,
  mentionCountSchema,
  mentionsSchema,
  namedAccountsRequestSchema,
  namedAccountsSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { noDiscussion } from "../data/discussion-access.ts";
import type { MentionAccess } from "../data/mentions.ts";
import { NotFoundError } from "../errors.ts";
import { addressPart } from "./request-checks.ts";

const subjectParams = z.object({ kind: addressPart, id: addressPart });

export function mentionRoutes(
  mentions: MentionAccess,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/discussions/:kind/:id/mentionable",
      {
        schema: {
          params: subjectParams,
          response: { 200: mentionableSchema },
        },
      },
      async (request) => {
        const kind = discussedKindSchema.safeParse(request.params.kind);
        if (!kind.success) throw new NotFoundError(noDiscussion);
        return mentions.mentionable(request.actor, {
          kind: kind.data,
          id: request.params.id,
        });
      },
    );
    app.post(
      "/api/accounts/named",
      {
        schema: {
          body: namedAccountsRequestSchema,
          response: { 200: namedAccountsSchema },
        },
      },
      async (request) =>
        mentions.namedAccounts(
          request.actor,
          { kind: request.body.kind, id: request.body.id },
          request.body.accounts,
        ),
    );
    app.get(
      "/api/mentions",
      {
        schema: {
          querystring: z.object({
            before: addressPart.optional(),
            new: z.literal("true").optional(),
          }),
          response: { 200: mentionsSchema },
        },
      },
      async (request) =>
        mentions.list(request.actor, {
          before: request.query.before,
          onlyNew: request.query.new === "true",
        }),
    );
    app.get(
      "/api/mentions/count",
      { schema: { response: { 200: mentionCountSchema } } },
      async (request) => ({ new: await mentions.count(request.actor) }),
    );
    done();
  };
}
