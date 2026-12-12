// SPDX-License-Identifier: Apache-2.0

// Counting the queries a read makes, for tests that a read does no work twice.

import { createDatabase, type Database } from "@fathom/db";

export interface Query {
  text: string;
  params: unknown[];
}

// A database on the pool given that keeps every query made through it, with its parameters.
export function countingQueries(pool: Parameters<typeof createDatabase>[0]): {
  database: Database;
  queries: Query[];
} {
  const queries: Query[] = [];
  const database = createDatabase(pool, {
    logQuery: (text, params) => {
      queries.push({ text, params });
    },
  });
  return { database, queries };
}

// Whether a query reads the drafts of the kind of record given.
export const readsDraftsOf =
  (kind: string) =>
  ({ text, params }: Query): boolean =>
    /^select .* from "[a-z_]+"\."drafts"/u.test(text) && params.includes(kind);
