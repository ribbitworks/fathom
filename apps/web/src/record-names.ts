// SPDX-License-Identifier: Apache-2.0

// The names of the records keys name, as the reader is shown them: every key a page draws is asked
// for in one request, and each name kept as any other read is. Also the records a writer may link
// with #.

import {
  recordsToLinkSchema,
  mostNamedKeys,
  type NamedKey,
  namedRecordsSchema,
  type RecordKeyOf,
  recordKey,
} from "@fathom/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getJson, sendJsonFor } from "./api.ts";
import { afterDrawing, createBatcher } from "./batcher.ts";

// Names each record key asked for.
export const createNameBatcher = (
  send: (keys: readonly string[]) => Promise<readonly NamedKey[]>,
  schedule: (run: () => void) => void,
): ((key: string) => Promise<NamedKey>) =>
  createBatcher(send, schedule, (named) => named.key, mostNamedKeys);

const nameOf = createNameBatcher(
  async (keys) =>
    (
      await sendJsonFor(
        "POST",
        "/api/records/named",
        { keys },
        namedRecordsSchema,
      )
    ).records,
  afterDrawing,
);

// The record's kind, and its name where the reader is shown it.
export const useRecordName = (record: RecordKeyOf) => {
  const key = recordKey(record);
  return useQuery({
    queryKey: ["record-name", key],
    queryFn: () => nameOf(key),
  });
};

// Records come and go seldom while a page is open, so the list read for # is kept a while.
const recordsToLinkFreshFor = 60_000;

// Every record the reader may link with #, read once for the page and kept a while.
export const recordsToLinkQuery = queryOptions({
  queryKey: ["records-to-link"],
  staleTime: recordsToLinkFreshFor,
  queryFn: async ({ signal }) =>
    (await getJson("/api/records/to-link", recordsToLinkSchema, signal))
      .records,
});
