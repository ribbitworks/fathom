// SPDX-License-Identifier: Apache-2.0

// Mentions of accounts in messages, read as the picker, the names on screen, and the account's own
// list and count want them. Part of the data access layer.

import {
  type Database,
  mentions,
  messages,
  recordKeys,
  users,
} from "@fathom/db";
import {
  discussedKindSchema,
  discussionClass,
  type Mention,
  mentionLimits,
  type Mentionable,
  type Mentions,
  type NamedAccounts,
  notePlainText,
  readsDiscussionsOf,
} from "@fathom/shared";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { Actor } from "../access.ts";
import {
  readsDiscussion,
  requireDiscussion,
  type Subject,
} from "./discussion-access.ts";
import { readersOf } from "./mention-readers.ts";
import { createRecordNamers } from "./record-names.ts";
import { recordSensitiveReads } from "./record-views.ts";
import { isId, type PageReads } from "./shown-records.ts";

const startLength = 200;

// The accounts the picker offers: every one that may be mentioned other than the writer, by name and
// role, never by address, for the picker to keep and narrow as a name is typed.
async function mentionable(
  database: Database,
  actor: Actor,
  subject: Subject,
): Promise<Mentionable> {
  await requireDiscussion(database, actor, subject);
  return {
    accounts: (await readersOf(database, subject)).accounts.filter(
      ({ id }) => id !== actor.user.id,
    ),
  };
}

// Each account asked for that reads the discussion or that its messages mention, by its current
// name, and whether it reads the discussion now.
async function namedAccounts(
  database: Database,
  actor: Actor,
  subject: Subject,
  accounts: readonly string[],
): Promise<NamedAccounts> {
  await requireDiscussion(database, actor, subject);
  if (accounts.length === 0) return { accounts: [] };
  const readers = new Set(
    (await readersOf(database, subject)).accounts.map(({ id }) => id),
  );
  const mentionedHere = database
    .select({ id: mentions.userId })
    .from(mentions)
    .innerJoin(messages, eq(messages.id, mentions.messageId))
    .where(
      and(
        eq(messages.subjectKind, subject.kind),
        eq(messages.subjectId, subject.id),
      ),
    );
  const found = await database
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(
      and(
        inArray(users.id, [...accounts]),
        or(inArray(users.id, [...readers]), inArray(users.id, mentionedHere)),
      ),
    );
  return {
    accounts: found.map(({ id, name }) => ({
      id,
      name,
      reads: readers.has(id),
    })),
  };
}

// A mention the actor hasn't read the discussion up to, its message not deleted.
const isNewMention = sql`(${messages.deletedAt} IS NULL AND ${mentions.seenAt} IS NULL)`;

// A mention's place in the actor's list, by when it was made and then by its message.
const placed = sql`(${mentions.mentionedAt}, ${mentions.messageId})`;

const placeOf = (actor: Actor, messageId: string) =>
  sql`(SELECT ${mentions.mentionedAt}, ${mentions.messageId} FROM ${mentions}
    WHERE ${mentions.userId} = ${actor.user.id} AND ${mentions.messageId} = ${messageId})`;

// The names of the records among those given whose discussions the actor reads, each kind's page
// read once for the request.
async function readNames(
  database: Database,
  actor: Actor,
  subjects: readonly Subject[],
  reads: PageReads,
): Promise<Map<string, string>> {
  const namers = createRecordNamers(database);
  const names = new Map<string, string>();
  for (const kind of new Set(subjects.map((subject) => subject.kind))) {
    if (!readsDiscussionsOf(actor, kind)) continue;
    const ids = subjects
      .filter((subject) => subject.kind === kind)
      .map(({ id }) => id);
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    const named = await namers[kind](actor, ids, reads);
    for (const [id, { name }] of named) names.set(`${kind}:${id}`, name);
  }
  return names;
}

// A page of the actor's mentions after a place, all or only the new ones, among the discussions they
// read now, read until a page is shown or none are left, so mentions hidden from them never leave a
// page empty.
async function shownMentions(
  database: Database,
  actor: Actor,
  { before, onlyNew }: MentionsAsked,
): Promise<{ shown: Mention[]; older: boolean }> {
  const { page } = mentionLimits;
  const reads: PageReads = {};
  const shown: Mention[] = [];
  let from = before;
  for (;;) {
    const rows = await database
      .select({
        messageId: mentions.messageId,
        kind: messages.subjectKind,
        recordId: messages.subjectId,
        keyNumber: recordKeys.keyNumber,
        authorName: users.name,
        body: messages.body,
        mentionedAt: mentions.mentionedAt,
        isNew: isNewMention.mapWith(Boolean),
      })
      .from(mentions)
      .innerJoin(messages, eq(messages.id, mentions.messageId))
      .innerJoin(users, eq(users.id, messages.authorId))
      .innerJoin(
        recordKeys,
        and(
          eq(recordKeys.kind, messages.subjectKind),
          // Keys hold every kind's identifier as text.
          eq(recordKeys.recordId, sql`${messages.subjectId}::text`),
        ),
      )
      .where(
        and(
          eq(mentions.userId, actor.user.id),
          onlyNew ? isNewMention : undefined,
          from === undefined
            ? undefined
            : sql`${placed} < ${placeOf(actor, from)}`,
        ),
      )
      .orderBy(desc(mentions.mentionedAt), desc(mentions.messageId))
      .limit(page + 1);
    const names = await readNames(
      database,
      actor,
      rows.map((row) => ({
        // The database's check keeps every row to the discussed kinds.
        kind: discussedKindSchema.parse(row.kind),
        id: row.recordId,
      })),
      reads,
    );
    for (const { body, ...row } of rows) {
      const recordName = names.get(`${row.kind}:${row.recordId}`);
      if (recordName === undefined) continue;
      if (shown.length === page) return { shown, older: true };
      shown.push({
        ...row,
        kind: discussedKindSchema.parse(row.kind),
        recordName,
        start: body === null ? null : notePlainText(body).slice(0, startLength),
        mentionedAt: row.mentionedAt.toISOString(),
      });
    }
    if (rows.length <= page) return { shown, older: false };
    from = rows.at(-1)?.messageId;
  }
}

// Which of the actor's mentions are asked for: those before a mention, if any, and only the new ones,
// as the Overview shows, or every one.
export interface MentionsAsked {
  before: string | undefined;
  onlyNew: boolean;
}

// The actor's mentions, newest first, a page at a time, recording the reads of a person's or
// planned hire's discussion whose words it shows.
async function listMentions(
  database: Database,
  actor: Actor,
  asked: MentionsAsked,
): Promise<Mentions> {
  if (asked.before !== undefined && !isId(asked.before)) {
    return { mentions: [], olderBefore: false };
  }
  const { shown, older } = await shownMentions(database, actor, asked);
  await recordSensitiveReads(
    database,
    actor,
    [
      ...new Map(
        shown.map(({ kind, recordId }) => [
          `${kind}:${recordId}`,
          { kind, id: recordId },
        ]),
      ).values(),
    ].map((record) => ({
      record,
      dataClass: discussionClass(actor.dataClasses, record.kind),
    })),
    "discussion-read",
  );
  return { mentions: shown, olderBefore: older };
}

// How many of the actor's mentions are new, among the discussions they read now, reading only the
// records that have new ones, each alone, rather than their kinds' pages, since few have.
async function countMentions(
  database: Database,
  actor: Actor,
): Promise<number> {
  const counted = await database
    .select({
      kind: messages.subjectKind,
      id: messages.subjectId,
      new: sql<number>`count(*)`.mapWith(Number),
    })
    .from(mentions)
    .innerJoin(messages, eq(messages.id, mentions.messageId))
    .where(and(eq(mentions.userId, actor.user.id), isNewMention))
    .groupBy(messages.subjectKind, messages.subjectId);
  const read = await Promise.all(
    counted.map(async ({ kind, id, new: count }) =>
      // The database's check keeps every row to the discussed kinds.
      (await readsDiscussion(database, actor, {
        kind: discussedKindSchema.parse(kind),
        id,
      }))
        ? count
        : 0,
    ),
  );
  return read.reduce((total, count) => total + count, 0);
}

export interface MentionAccess {
  mentionable(actor: Actor, subject: Subject): Promise<Mentionable>;
  namedAccounts(
    actor: Actor,
    subject: Subject,
    accounts: readonly string[],
  ): Promise<NamedAccounts>;
  list(actor: Actor, asked: MentionsAsked): Promise<Mentions>;
  count(actor: Actor): Promise<number>;
}

export function createMentionAccess(database: Database): MentionAccess {
  return {
    mentionable: async (actor, subject) =>
      mentionable(database, actor, subject),
    namedAccounts: async (actor, subject, accounts) =>
      namedAccounts(database, actor, subject, accounts),
    list: async (actor, asked) => listMentions(database, actor, asked),
    count: async (actor) => countMentions(database, actor),
  };
}
