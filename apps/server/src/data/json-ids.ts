// SPDX-License-Identifier: Apache-2.0

// Reading identifiers out of the JSON that drafts and changes keep values in. Part of the data access
// layer.

import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

// The identifiers a JSON value holds at a path, one row each.
export const idsAt = (json: SQL | AnyPgColumn, path: string) =>
  sql<string>`(jsonb_path_query(${json}, ${path}::jsonpath) #>> '{}')::uuid`;
