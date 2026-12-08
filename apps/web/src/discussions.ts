// SPDX-License-Identifier: Apache-2.0

// A record's discussion as the browser reads it: a page of messages at a time, how many each record
// of a kind has, posting to it and marking it read.

import {
  type Discussion,
  type DiscussedKind,
  discussionSchema,
  mentionableSchema,
  messageCountsSchema,
} from "@fathom/shared";
import {
  infiniteQueryOptions,
  type InfiniteData,
  queryOptions,
} from "@tanstack/react-query";
import { getJson, sendJson, sendJsonFor } from "./api.ts";

// The record a discussion is about.
export interface Subject {
  kind: DiscussedKind;
  id: string;
}

const discussionPath = ({ kind, id }: Subject) =>
  `/api/discussions/${kind}/${id}`;

export const countsQuery = (kind: DiscussedKind) =>
  queryOptions({
    queryKey: ["discussions", "counts", kind],
    queryFn: () =>
      getJson(`/api/discussions/counts/${kind}`, messageCountsSchema),
  });

// How long a discussion read is used as it stands, so one read as its row is pointed at isn't read
// again as the panel opens straight after.
const freshFor = 10_000;

// Every account that may be mentioned in the discussion, kept while it is open, so @ lists them at
// once and narrows them as a name is typed.
export const mentionableQuery = (subject: Subject) =>
  queryOptions({
    queryKey: ["mentionable", subject.kind, subject.id],
    // Not read again each time the window comes back to the front; the panel marks it old as it
    // closes, so reopening reads it again.
    staleTime: freshFor,
    queryFn: async ({ signal }) =>
      (
        await getJson(
          `${discussionPath(subject)}/mentionable`,
          mentionableSchema,
          signal,
        )
      ).accounts,
  });

// The newest page first, then each page of the messages before it.
export const discussionQuery = (subject: Subject) =>
  infiniteQueryOptions({
    queryKey: ["discussions", subject.kind, subject.id],
    staleTime: freshFor,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      getJson(
        pageParam === null
          ? discussionPath(subject)
          : `${discussionPath(subject)}?before=${pageParam}`,
        discussionSchema,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page) =>
      page.olderBefore ? page.messages[0]?.id : undefined,
  });

// The messages read so far, oldest first.
export const messagesOf = (data: InfiniteData<Discussion> | undefined) =>
  (data?.pages ?? []).toReversed().flatMap(({ messages }) => messages);

// Marks a post's mutation, so a page knows one is under way even once its panel is closed.
export const postingKey = ["discussions", "post"] as const;

// Posts a message, answering the discussion's newest page, the message last in it.
export const postMessage = (subject: Subject, body: string) =>
  sendJsonFor(
    "POST",
    `${discussionPath(subject)}/messages`,
    { body },
    discussionSchema,
  );

// Marks the discussion read up to the newest message shown, so one posted meanwhile stays new.
export const markRead = (subject: Subject, messageId: string) =>
  sendJson("PUT", `${discussionPath(subject)}/read`, { messageId });
