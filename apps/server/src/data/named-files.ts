// SPDX-License-Identifier: Apache-2.0

// Which files something still names, for clean-up and the room report. Part of the data access layer.

import { drafts, fieldValues, plannedHires, privateChanges } from "@fathom/db";
import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { idsAt } from "./json-ids.ts";

const namedIn = (column: AnyPgColumn) =>
  sql`SELECT ${idsAt(column, "$.*.files[*].id")}`;

// Every file named now: by a value, other than a filled planned hire's, which can't change again
// and would keep its file for good, or by a draft or a private change, or what one started from.
// History names files for good, so it doesn't count. A file named without an identifier is left
// out, so it can't make every file count as unnamed.
export const namedFiles = sql`
  SELECT named.id FROM (
    SELECT ${fieldValues.fileId} FROM ${fieldValues}
      LEFT JOIN ${plannedHires} ON ${plannedHires.id} = ${fieldValues.plannedHireId}
      WHERE ${fieldValues.fileId} IS NOT NULL AND ${plannedHires.filledBy} IS NULL
    UNION ${namedIn(drafts.fields)} FROM ${drafts}
    UNION ${namedIn(privateChanges.fields)} FROM ${privateChanges}
    UNION ${namedIn(privateChanges.startedFrom)} FROM ${privateChanges}
  ) AS named(id)
  WHERE named.id IS NOT NULL`;
