// SPDX-License-Identifier: Apache-2.0

// Files a Files column holds: each file's details, and its bytes in pieces apart from them, so
// reading a table never reads a file.

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./schema-accounts.ts";
import { fathomSchema } from "./schema-core.ts";

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// A file uploaded to a column: its name, its type, which its first bytes were checked against, and
// its size as declared when the upload began. It has no foreign key to its column, since Undo can
// put a removed column back under the same identifier. Once nothing names it, clean-up gives up its
// bytes and then its row.
export const files = fathomSchema.table(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fieldId: uuid("field_id").notNull(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Set once all of it has arrived and passed its checks.
    complete: boolean("complete").notNull().default(false),
    // When its bytes were given up, or its upload failed.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("files_uploaded_by_index").on(table.uploadedBy, table.uploadedAt),
    check("files_name", sql`char_length(${table.name}) BETWEEN 1 AND 200`),
    check(
      "files_type",
      sql`${table.type} IN ('png', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'md', 'csv', 'docx', 'xlsx', 'pptx')`,
    ),
    check("files_size", sql`${table.size} BETWEEN 1 AND 10485760`),
  ],
);

// A file's bytes, in pieces numbered from 0. The migration keeps them uncompressed, since files
// such as images and documents already are.
export const fileParts = fathomSchema.table(
  "file_parts",
  {
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    part: integer("part").notNull(),
    bytes: bytes("bytes").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.fileId, table.part] }),
    check("file_parts_part", sql`${table.part} >= 0`),
    check(
      "file_parts_size",
      sql`octet_length(${table.bytes}) BETWEEN 1 AND 262144`,
    ),
  ],
);
