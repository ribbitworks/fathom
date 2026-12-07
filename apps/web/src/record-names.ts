// SPDX-License-Identifier: Apache-2.0

// The names of the records keys name, as the reader is shown them: every key a page draws is asked
// for in one request, and each name kept as any other read is.

import {
  mostNamedKeys,
  type NamedKey,
  namedRecordsSchema,
  type RecordKeyOf,
  recordKey,
} from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { sendJsonFor } from "./api.ts";

interface Waiting<Named> {
  resolve: (named: Named) => void;
  reject: (error: unknown) => void;
}

// Answers each key asked for, sending every key asked for before the request goes, each once, in
// requests of at most as many keys as the server answers at once.
export function createBatcher<Named>(
  send: (keys: readonly string[]) => Promise<readonly Named[]>,
  schedule: (run: () => void) => void,
  keyOf: (named: Named) => string,
  most: number,
): (key: string) => Promise<Named> {
  let waiting = new Map<string, Waiting<Named>[]>();
  const sendWaiting = () => {
    const asked = waiting;
    waiting = new Map();
    const entries = [...asked];
    for (let start = 0; start < entries.length; start += most) {
      const some = entries.slice(start, start + most);
      send(some.map(([key]) => key)).then(
        (answers) => {
          for (const [key, waiters] of some) {
            const named = answers.find((answer) => keyOf(answer) === key);
            for (const { resolve, reject } of waiters) {
              if (named === undefined) reject(new Error(`${key} wasn't named`));
              else resolve(named);
            }
          }
        },
        (error: unknown) => {
          for (const [, waiters] of some) {
            for (const { reject } of waiters) reject(error);
          }
        },
      );
    }
  };
  return (key) =>
    new Promise((resolve, reject) => {
      const first = waiting.size === 0;
      waiting.set(key, [...(waiting.get(key) ?? []), { resolve, reject }]);
      if (first) schedule(sendWaiting);
    });
}

// Every name drawn in one go is asked for before the request is sent.
export const afterDrawing = (run: () => void): void => {
  setTimeout(run, 0);
};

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
