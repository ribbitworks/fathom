// SPDX-License-Identifier: Apache-2.0

// Discussions on records: reading a page of one, posting to it, marking it read, and counting a
// kind's messages. Part of the data access layer.

import {
  changeSets,
  changes,
  type Database,
  discussionReads,
  messages,
  users,
} from "@fathom/db";
import {
  dayLimitProblem,
  type DiscussedKind,
  type Discussion,
  discussionClass,
  discussionLimits,
  type MessageCounts,
  messageProblem,
  readsDiscussionsOf,
} from "@fathom/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Actor } from "../access.ts";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.ts";
import { recordChanges, type Transaction } from "./changes.ts";
import { recordSensitiveRead } from "./record-views.ts";
import { isId, shownRecord, shownRecords } from "./shown-records.ts";
import { readTimeZone, startOfToday } from "./today.ts";

export const noDiscussion = "There is no such discussion";

export const noMessage = "There is no such message";

export interface Subject {
  kind: DiscussedKind;
  id: string;
}

// Where in a discussion a page is read: the newest, those before a message, or those around one.
export type PageAt = { before: string } | { at: string } | undefined;

export interface DiscussionAccess {
  // A page of a record's discussion, recording the read of a person's or planned hire's.
  read(actor: Actor, subject: Subject, at: PageAt): Promise<Discussion>;
  // Posts a message, and answers the discussion's newest page, which ends with it.
  post(actor: Actor, subject: Subject, body: string): Promise<Discussion>;
  markRead(actor: Actor, subject: Subject, messageId: string): Promise<void>;
  counts(actor: Actor, kind: DiscussedKind): Promise<MessageCounts>;
}

// The one rule: a discussion is read and written by whoever is shown its record now, with the
// class its kind's discussions need. Anything else is answered as a discussion that isn't there.
async function requireDiscussion(
  database: Database,
  actor: Actor,
  { kind, id }: Subject,
): Promise<void> {
  if (
    !isId(id) ||
    !readsDiscussionsOf(actor, kind) ||
    (await shownRecord(database, actor, kind, id)) === undefined
  ) {
    throw new NotFoundError(noDiscussion);
  }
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
): Promise<Discussion> {
  const { page } = discussionLimits;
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
): Promise<Discussion> {
  const { page } = discussionLimits;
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
  const half = page / 2;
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
): Promise<Discussion> {
  if (at === undefined) {
    return readBefore(database, actor, subject, undefined);
  }
  const messageId = "at" in at ? at.at : at.before;
  await requireMessage(database, subject, messageId);
  return "at" in at
    ? readAround(database, actor, subject, messageId)
    : readBefore(database, actor, subject, messageId);
}

// Refuses a change to messages past the day's limit. The account is locked first, so two posts at
// once are counted one after the other.
async function refuseOverDayLimit(
  transaction: Transaction,
  actor: Actor,
  timeZone: string,
): Promise<void> {
  await transaction.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`fathom.messages:${actor.user.id}`}, 0))`,
  );
  const madeToday = await transaction.$count(
    changes,
    and(
      eq(changes.recordType, "message"),
      inArray(
        changes.changeSetId,
        transaction
          .select({ id: changeSets.id })
          .from(changeSets)
          .where(
            and(
              eq(changeSets.madeBy, actor.user.id),
              eq(changeSets.kind, "edit"),
              gte(changeSets.madeAt, startOfToday(timeZone)),
            ),
          ),
      ),
    ),
  );
  const problem = dayLimitProblem(madeToday);
  if (problem !== undefined) throw new ConflictError(problem);
}

async function postMessage(
  database: Database,
  actor: Actor,
  subject: Subject,
  body: string,
): Promise<void> {
  const problem = messageProblem(body);
  if (problem !== undefined) throw new BadRequestError(problem);
  const timeZone = await readTimeZone(database);
  await database.transaction(async (transaction) => {
    await refuseOverDayLimit(transaction, actor, timeZone);
    const id = randomUUID();
    await transaction.insert(messages).values({
      id,
      subjectKind: subject.kind,
      subjectId: subject.id,
      authorId: actor.user.id,
      body,
    });
    await recordChanges(transaction, actor, [
      {
        recordType: "message",
        recordId: id,
        action: "created",
        field: "body",
        tier: discussionClass(actor.dataClasses, subject.kind),
        oldValue: null,
        newValue: body,
      },
    ]);
  });
}

// Read up to a message of the discussion, by its own time in the database; never back to an
// earlier one.
async function markRead(
  database: Database,
  actor: Actor,
  subject: Subject,
  messageId: string,
): Promise<void> {
  await requireMessage(database, subject, messageId);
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

export function createDiscussionAccess(database: Database): DiscussionAccess {
  return {
    async read(actor, subject, at) {
      await requireDiscussion(database, actor, subject);
      const page = await readPage(database, actor, subject, at);
      await recordSensitiveRead(
        database,
        actor,
        subject,
        discussionClass(actor.dataClasses, subject.kind),
        "discussion-read",
      );
      return page;
    },
    async post(actor, subject, body) {
      await requireDiscussion(database, actor, subject);
      await postMessage(database, actor, subject, body);
      return readBefore(database, actor, subject, undefined);
    },
    async markRead(actor, subject, messageId) {
      await requireDiscussion(database, actor, subject);
      await markRead(database, actor, subject, messageId);
    },
    counts: async (actor, kind) => readCounts(database, actor, kind),
  };
}
