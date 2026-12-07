// SPDX-License-Identifier: Apache-2.0

// The signed-in account's mentions in messages: every one, newest first, for the Mentions page and
// the Overview, and how many are new, which the sidebar shows on every page.

import {
  type Mention,
  mentionCountSchema,
  mentionsSchema,
} from "@fathom/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getJson } from "./api.ts";

// Everything read about the account's mentions, which reading a discussion makes stale.
export const mentionsKey = ["mentions"] as const;

// Every page of them, each from before the last one read, so the page can search and sort them
// all.
async function readMentions(signal: AbortSignal): Promise<Mention[]> {
  const read: Mention[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await getJson(
      before === undefined
        ? "/api/mentions"
        : `/api/mentions?before=${encodeURIComponent(before)}`,
      mentionsSchema,
      signal,
    );
    read.push(...page.mentions);
    before = page.mentions.at(-1)?.messageId;
    if (!page.olderBefore || before === undefined) return read;
  }
}

export const mentionsQuery = queryOptions({
  queryKey: [...mentionsKey, "list"],
  queryFn: ({ signal }) => readMentions(signal),
});

// Read again each minute, so a mention posted since shows without opening another page.
const countRefresh = 60_000;

export const mentionCountQuery = queryOptions({
  queryKey: [...mentionsKey, "count"],
  queryFn: ({ signal }) =>
    getJson("/api/mentions/count", mentionCountSchema, signal),
  refetchInterval: countRefresh,
});

// How many of the account's mentions are new, none until the count is read.
export const useNewMentions = (): number =>
  useQuery(mentionCountQuery).data?.new ?? 0;
