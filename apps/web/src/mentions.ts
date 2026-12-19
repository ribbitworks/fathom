// SPDX-License-Identifier: Apache-2.0

// The signed-in account's mentions in messages: every one, for the Mentions page; the new ones, for
// the Overview; and how many are new, for the sidebar.

import {
  type Mention,
  mentionCountSchema,
  mentionsSchema,
} from "@fathom/shared";
import {
  queryOptions,
  useIsFetching,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { freshFor, getJson } from "./api.ts";

// Every page of them, newest first, each from before the last one read, so a table can search and
// sort them all.
async function readMentions(
  signal: AbortSignal,
  onlyNew: boolean,
): Promise<Mention[]> {
  const read: Mention[] = [];
  let before: string | undefined;
  for (;;) {
    const asked = new URLSearchParams();
    if (onlyNew) asked.set("new", "true");
    if (before !== undefined) asked.set("before", before);
    const query = asked.toString();
    const page = await getJson(
      query === "" ? "/api/mentions" : `/api/mentions?${query}`,
      mentionsSchema,
      signal,
    );
    read.push(...page.mentions);
    before = page.mentions.at(-1)?.messageId;
    if (!page.olderBefore || before === undefined) return read;
  }
}

// Every read of the account's mentions, read again once a discussion is read.
export const mentionsKey = ["mentions"] as const;

// Every page of them, read again as the page opens or a discussion is read, not each time the
// window comes back to the front.
export const mentionsQuery = queryOptions({
  queryKey: [...mentionsKey, "all"],
  refetchOnWindowFocus: false,
  queryFn: ({ signal }) => readMentions(signal, false),
});

// The new ones alone, read again whenever the count of them changes.
export const newMentionsQuery = (count: number) =>
  queryOptions({
    queryKey: [...mentionsKey, "new", count],
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => readMentions(signal, true),
  });

export const mentionCountQuery = queryOptions({
  queryKey: [...mentionsKey, "count"],
  staleTime: freshFor,
  queryFn: ({ signal }) =>
    getJson("/api/mentions/count", mentionCountSchema, signal),
});

// How many of the account's mentions are new, none until the count is read.
export const useNewMentions = (): number =>
  useQuery(mentionCountQuery).data?.new ?? 0;

// Asks for the count again as each page opens, so the sidebar's count follows mentions posted since
// without a timer keeping the session alive. It waits until the page's own reads are done, so it
// never holds them up, and draws nothing, so only it follows what is being read.
export function MentionsAskedEachPage(): null {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const busy = useIsFetching() > 0;
  const queryClient = useQueryClient();
  const asked = useRef(pathname);
  useEffect(() => {
    if (busy || asked.current === pathname) return;
    // A page's reads start as it draws, just after it opens.
    const timer = setTimeout(() => {
      asked.current = pathname;
      void queryClient.refetchQueries(
        { queryKey: mentionCountQuery.queryKey },
        { cancelRefetch: false },
      );
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [pathname, busy, queryClient]);
  return null;
}
