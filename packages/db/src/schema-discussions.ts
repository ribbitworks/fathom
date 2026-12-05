// SPDX-License-Identifier: Apache-2.0

// Discussions on records: their messages, and when each account last read each discussion.

import { sql } from "drizzle-orm";
import {
  check,
  index,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./schema-accounts.ts";
import { fathomSchema } from "./schema-core.ts";

const discussedKinds = sql.raw(
  "('feature', 'activity', 'project', 'proposal', 'customer', 'milestone', 'release', 'schedule', 'person', 'hire')",
);

// A message in a record's discussion. It has no foreign key to its record, which may be in any
// table, or removed. A deleted message keeps its row and place, its words only in the history.
export const messages = fathomSchema.table(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectKind: text("subject_kind").notNull(),
    subjectId: uuid("subject_id").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    body: text("body"),
    // The clock when the row is written, so messages posted in one transaction keep their order.
    postedAt: timestamp("posted_at", { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("messages_discussion_index").on(
      table.subjectKind,
      table.subjectId,
      table.postedAt,
      table.id,
    ),
    check("messages_kind", sql`${table.subjectKind} IN ${discussedKinds}`),
    check(
      "messages_deleted",
      sql`(${table.body} IS NULL) = (${table.deletedAt} IS NOT NULL)`,
    ),
    check("messages_body", sql`${table.body} <> ''`),
  ],
);

// When an account last read a discussion: up to the newest message it was shown.
export const discussionReads = fathomSchema.table(
  "discussion_reads",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subjectKind: text("subject_kind").notNull(),
    subjectId: uuid("subject_id").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.subjectKind, table.subjectId],
    }),
    check(
      "discussion_reads_kind",
      sql`${table.subjectKind} IN ${discussedKinds}`,
    ),
  ],
);
