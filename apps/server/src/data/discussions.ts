// SPDX-License-Identifier: Apache-2.0

// Discussions on records: reading a page of one, posting, editing and deleting messages through
// message-changes.ts, marking a discussion read, and counting a kind's messages. Part of the data
// access layer.

import { type Database, discussionReads, messages, users } from "@fathom/db";
import {
  type DiscussedKind,
  type Discussion,
  discussionClass,
  type MessageCounts,
  type Posted,
  readsDiscussionsOf,
  isId,
} from "@fathom/shared";
import { and, asc, count, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import {
  noMessage,
  requireDiscussion,
  type Subject,
} from "./discussion-access.ts";
import { markMentionsSeen } from "./mention-changes.ts";
import { deleteMessage, editMessage, postMessage } from "./message-changes.ts";
import { recordSensitiveRead } from "./record-views.ts";
import { shownRecords } from "./shown-records.ts";

// Where in a discussion a page is read: the newest, those before a message, or those around one.
export type PageAt = { before: string } | { at: string } | undefined;

export interface DiscussionAccess {
  // A page of a record's discussion, recording the read of a person's or planned hire's.
  read(actor: Actor, subject: Subject, at: PageAt): Promise<Discussion>;
  // Posts a message, and answers the discussion's newest page, which ends with it.
  post(actor: Actor, subject: Subject, body: string): Promise<Posted>;
  // Each answers its change set, for Undo.
  edit(actor: Actor, messageId: string, body: string): Promise<string | null>;
  remove(actor: Actor, messageId: string): Promise<string | null>;
  markRead(actor: Actor, subject: Subject, messageId: string): Promise<void>;
  counts(actor: Actor, kind: DiscussedKind): Promise<MessageCounts>;
}

const ofSubject = ({ kind, id }: Subject): SQL | undefined =>
  and(eq(messages.subjectKind, kind), eq(messages.subjectId, id));

// Someone else's message, not deleted, posted since the reader last read its discussion, as read
// beside the reader's row of discussion_reads.
const isNewTo = (actor: Actor): SQL =>
  sql`(${messages.authorId} <> ${actor.user.id}
    AND ${messages.deletedAt} IS NULL
    AND ${messages.postedAt} > coalesce(${discussionReads.readAt}, '-infinity'))`;

const readBy = (actor: Actor): SQL | undefined =>
  and(
    eq(discussionReads.userId, actor.user.id),
    eq(discussionReads.subjectKind, messages.subjectKind),
    eq(discussionReads.subjectId, messages.subjectId),
  );

// A message's place in its discussion, by when it was posted and then by its ID, compared in the
// database, which keeps times finer than JavaScript does.
const placeOf = (messageId: string): SQL =>
  sql`(SELECT ${messages.postedAt}, ${messages.id} FROM ${messages} WHERE ${messages.id} = ${messageId})`;

const placed = sql`(${messages.postedAt}, ${messages.id})`;

// Messages of a discussion from a place, newest or oldest first, one more than wanted, to tell
// whether more lie beyond.
function readRows(
  database: Pick<Database, "select">,
  actor: Actor,
  subject: Subject,
  {
    from,
    newestFirst,
    wanted,
  }: { from: SQL | undefined; newestFirst: boolean; wanted: number },
) {
  const order = newestFirst
    ? [desc(messages.postedAt), desc(messages.id)]
    : [asc(messages.postedAt), asc(messages.id)];
  return database
    .select({
      id: messages.id,
      authorId: messages.authorId,
      authorName: users.name,
      postedAt: messages.postedAt,
      editedAt: messages.editedAt,
      body: messages.body,
      isNew: isNewTo(actor).mapWith(Boolean),
    })
    .from(messages)
    .innerJoin(users, eq(users.id, messages.authorId))
    .leftJoin(discussionReads, readBy(actor))
    .where(and(ofSubject(subject), from))
    .orderBy(...order)
    .limit(wanted + 1);
}

type Row = Awaited<ReturnType<typeof readRows>>[number];

const messagesOut = (actor: Actor, rows: readonly Row[]) =>
  rows.map((row) => ({
    id: row.id,
    authorName: row.authorName,
    own: row.authorId === actor.user.id,
    postedAt: row.postedAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    body: row.body,
    isNew: row.isNew,
  }));

// Refuses a message that isn't in the discussion, as one that doesn't exist.
async function requireMessage(
  database: Database,
  subject: Subject,
  messageId: string,
): Promise<void> {
  const found = isId(messageId)
    ? await database.$count(
        messages,
        and(ofSubject(subject), eq(messages.id, messageId)),
      )
    : 0;
  if (found === 0) throw new NotFoundError(noMessage);
}

// The newest page, or the one before a message.
async function readBefore(
  database: Database,
  actor: Actor,
  subject: Subject,
  messageId: string | undefined,
  page: number,
): Promise<Discussion> {
  const rows = await readRows(database, actor, subject, {
    from:
      messageId === undefined
        ? undefined
        : sql`${placed} < ${placeOf(messageId)}`,
    newestFirst: true,
    wanted: page,
  });
  return {
    messages: messagesOut(actor, rows.slice(0, page).toReversed()),
    olderBefore: rows.length > page,
    newerAfter: messageId !== undefined,
  };
}

// A page holding a message, as near its middle as the discussion allows.
async function readAround(
  database: Database,
  actor: Actor,
  subject: Subject,
  messageId: string,
  page: number,
): Promise<Discussion> {
  const older = await readRows(database, actor, subject, {
    from: sql`${placed} < ${placeOf(messageId)}`,
    newestFirst: true,
    wanted: page,
  });
  const newer = await readRows(database, actor, subject, {
    from: sql`${placed} >= ${placeOf(messageId)}`,
    newestFirst: false,
    wanted: page,
  });
  // An odd page gives the message and those after it the larger half, so the page stays whole.
  const half = Math.ceil(page / 2);
  const newerTaken = Math.min(
    newer.length,
    Math.max(half, page - older.length),
  );
  const olderTaken = Math.min(older.length, page - newerTaken);
  return {
    messages: messagesOut(actor, [
      ...older.slice(0, olderTaken).toReversed(),
      ...newer.slice(0, newerTaken),
    ]),
    olderBefore: older.length > olderTaken,
    newerAfter: newer.length > newerTaken,
  };
}

async function readPage(
  database: Database,
  actor: Actor,
  subject: Subject,
  at: PageAt,
  page: number,
): Promise<Discussion> {
  if (at === undefined) {
    return readBefore(database, actor, subject, undefined, page);
  }
  const messageId = "at" in at ? at.at : at.before;
  await requireMessage(database, subject, messageId);
  return "at" in at
    ? readAround(database, actor, subject, messageId, page)
    : readBefore(database, actor, subject, messageId, page);
}

// Read up to a message of the discussion, by its own time in the database, never back to an
// earlier one, with the reader's mentions up to it seen.
async function markRead(
  database: Database,
  actor: Actor,
  subject: Subject,
  messageId: string,
): Promise<void> {
  await requireMessage(database, subject, messageId);
  await markMentionsSeen(database, actor, subject, placeOf(messageId));
  await database
    .insert(discussionReads)
    .select(
      database
        .select({
          userId: sql`${actor.user.id}`.as("user_id"),
          subjectKind: messages.subjectKind,
          subjectId: messages.subjectId,
          readAt: messages.postedAt,
        })
        .from(messages)
        .where(eq(messages.id, messageId)),
    )
    .onConflictDoUpdate({
      target: [
        discussionReads.userId,
        discussionReads.subjectKind,
        discussionReads.subjectId,
      ],
      set: {
        readAt: sql`greatest(${discussionReads.readAt}, excluded.read_at)`,
      },
    });
}

async function readCounts(
  database: Database,
  actor: Actor,
  kind: DiscussedKind,
): Promise<MessageCounts> {
  if (!readsDiscussionsOf(actor, kind)) return { counts: [] };
  const shown = [...(await shownRecords(database, actor, kind))];
  if (shown.length === 0) return { counts: [] };
  const counted = await database
    .select({
      id: messages.subjectId,
      messages: count(),
      new: sql<number>`count(*) FILTER (WHERE ${isNewTo(actor)})`.mapWith(
        Number,
      ),
    })
    .from(messages)
    .leftJoin(discussionReads, readBy(actor))
    .where(
      and(
        eq(messages.subjectKind, kind),
        sql`${messages.subjectId} = ANY(${sql.param(shown)}::uuid[])`,
        isNull(messages.deletedAt),
      ),
    )
    .groupBy(messages.subjectId);
  return { counts: counted };
}

export function createDiscussionAccess(
  database: Database,
  page: number,
): DiscussionAccess {
  return {
    async read(actor, subject, at) {
      await requireDiscussion(database, actor, subject);
      const shown = await readPage(database, actor, subject, at, page);
      await recordSensitiveRead(
        database,
        actor,
        subject,
        discussionClass(actor.dataClasses, subject.kind),
        "discussion-read",
      );
      return shown;
    },
    async post(actor, subject, body) {
      const changeSetId = await postMessage(database, actor, subject, body);
      return {
        ...(await readBefore(database, actor, subject, undefined, page)),
        changeSetId,
      };
    },
    edit: async (actor, messageId, body) =>
      editMessage(database, actor, messageId, body),
    remove: async (actor, messageId) =>
      deleteMessage(database, actor, messageId),
    async markRead(actor, subject, messageId) {
      await requireDiscussion(database, actor, subject);
      await markRead(database, actor, subject, messageId);
    },
    counts: async (actor, kind) => readCounts(database, actor, kind),
  };
}
