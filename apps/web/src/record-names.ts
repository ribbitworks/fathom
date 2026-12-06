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

interface Waiting {
  resolve: (named: NamedKey) => void;
  reject: (error: unknown) => void;
}

// Names each key asked for, sending every key asked for before the request goes, each once, in
// requests the server answers.
export function createNameBatcher(
  send: (keys: readonly string[]) => Promise<readonly NamedKey[]>,
  schedule: (run: () => void) => void,
): (key: string) => Promise<NamedKey> {
  let waiting = new Map<string, Waiting[]>();
  const sendWaiting = () => {
    const asked = waiting;
    waiting = new Map();
    const keys = [...asked.keys()];
    for (let start = 0; start < keys.length; start += mostNamedKeys) {
      const some = keys.slice(start, start + mostNamedKeys);
      send(some).then(
        (answers) => {
          for (const key of some) {
            const named = answers.find((answer) => answer.key === key);
            for (const { resolve, reject } of asked.get(key) ?? []) {
              if (named === undefined) reject(new Error(`${key} wasn't named`));
              else resolve(named);
            }
          }
        },
        (error: unknown) => {
          for (const key of some) {
            for (const { reject } of asked.get(key) ?? []) reject(error);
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
  // Every key drawn in one go is asked for before the request is sent.
  (run) => {
    setTimeout(run, 0);
  },
);

// The record's kind, and its name where the reader is shown it.
export const useRecordName = (record: RecordKeyOf) => {
  const key = recordKey(record);
  return useQuery({
    queryKey: ["record-name", key],
    queryFn: () => nameOf(key),
  });
};
