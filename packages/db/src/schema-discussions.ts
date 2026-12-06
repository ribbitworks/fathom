// SPDX-License-Identifier: Apache-2.0

// Discussions on records: their messages, the accounts each mentions, and when each account last read
// each discussion.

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

// An account a message mentions, from when the post or edit that named them was saved, new until
// the account reads the discussion up to the message. A deleted message keeps its mentions, so Undo
// brings them back as they were.
export const mentions = fathomSchema.table(
  "mentions",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mentionedAt: timestamp("mentioned_at", { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    // When the account read the discussion up to the message; null while the mention is new.
    seenAt: timestamp("seen_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.userId] }),
    index("mentions_account_index").on(
      table.userId,
      table.mentionedAt,
      table.messageId,
    ),
  ],
);
