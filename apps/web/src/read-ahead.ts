// SPDX-License-Identifier: Apache-2.0

// Reading something the signed-in account keeps, such as its last views, while its session is
// still being read, so the first page shows with it.

import type { DataTag, QueryClient, QueryKey } from "@tanstack/react-query";

// Starts the read now, and returns the wait for it, which keeps the query's own options, such as
// how long its answer stays fresh. Its answer reaches the cache only once the session is known, so a signed-out 401 isn't taken for a session that ended; a failed read is left
// for the page's own query to try again.
export function readAhead<T>(
  queryClient: QueryClient,
  query: { queryKey: DataTag<QueryKey, T, Error> },
  read: () => Promise<T>,
): () => Promise<void> {
  const started =
    queryClient.getQueryData(query.queryKey) === undefined ? read() : undefined;
  // Left unread when the session sends the user elsewhere.
  started?.catch(() => undefined);
  return async () => {
    await queryClient
      .query({
        ...query,
        queryFn: started === undefined ? read : () => started,
      })
      .catch(() => undefined);
  };
}
