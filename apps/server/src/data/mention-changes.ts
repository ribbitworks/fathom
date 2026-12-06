// SPDX-License-Identifier: Apache-2.0

// Mentions of accounts as a message is saved: checked against who reads its discussion, kept in step
// with its words, and marked seen as the account reads the discussion. Part of the data access layer.

import { type Database, mentions, messages, users } from "@fathom/db";
import {
  mentionLimits,
  mentionOutsider,
  mentionsIn,
  publishBeforeMentioning,
  tooManyMentions,
} from "@fathom/shared";
import {
  and,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { noDiscussion, type Subject } from "./discussion-access.ts";
import { readersOf } from "./mention-readers.ts";
import { createRecordNamers } from "./record-names.ts";

// The record's name as the actor's page shows it.
export async function nameOf(
  database: Database,
  actor: Actor,
  { kind, id }: Subject,
): Promise<string> {
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  const named = await createRecordNamers(database)[kind](actor, [id], {});
  const name = named.get(id)?.name;
  if (name === undefined) throw new NotFoundError(noDiscussion);
  return name;
}

// The accounts a message's words mention, refused where they are too many, or where an account
// added doesn't read the discussion; those it mentioned before stay without asking again.
export async function checkMentions(
  database: Database,
  actor: Actor,
  subject: Subject,
  body: string,
  before: readonly string[] = [],
): Promise<string[]> {
  const named = mentionsIn(body);
  if (named.length > mentionLimits.message) {
    throw new ConflictError(tooManyMentions);
  }
  const added = named.filter(
    (account) => !before.includes(account) && account !== actor.user.id,
  );
  if (added.length === 0) return named;
  const readers = await readersOf(database, subject, added);
  if (!(await readers.readByRole(actor))) {
    throw new ConflictError(
      publishBeforeMentioning(await nameOf(database, actor, subject)),
    );
  }
  const reading = new Set(readers.accounts.map(({ id }) => id));
  if (added.some((account) => !reading.has(account))) {
    throw new ConflictError(
      mentionOutsider(await nameOf(database, actor, subject)),
    );
  }
  return named;
}

export const mentionedBy = async (
  transaction: Pick<Transaction, "select">,
  messageId: string,
): Promise<string[]> =>
  (
    await transaction
      .select({ userId: mentions.userId })
      .from(mentions)
      .where(eq(mentions.messageId, messageId))
  ).map(({ userId }) => userId);

// Keeps a message's mentions in step with the accounts it names: those it no longer names go, and
// those it names anew are mentioned from now. Its writer, and an account removed since, are left out.
export async function keepMentions(
  transaction: Transaction,
  messageId: string,
  named: readonly string[],
): Promise<void> {
  await transaction
    .delete(mentions)
    .where(
      and(
        eq(mentions.messageId, messageId),
        named.length === 0
          ? undefined
          : notInArray(mentions.userId, [...named]),
      ),
    );
  if (named.length === 0) return;
  await transaction
    .insert(mentions)
    .select(
      transaction
        .select({
          messageId: messages.id,
          userId: users.id,
          mentionedAt: sql<Date>`clock_timestamp()`.as("mentioned_at"),
          seenAt: sql<Date | null>`NULL::timestamptz`.as("seen_at"),
        })
        .from(users)
        .innerJoin(
          messages,
          and(eq(messages.id, messageId), ne(messages.authorId, users.id)),
        )
        .where(inArray(users.id, [...named])),
    )
    .onConflictDoNothing();
}

// Marks the actor's mentions in a discussion seen, up to and including a message, by its place.
export async function markMentionsSeen(
  database: Pick<Database, "update" | "select">,
  actor: Actor,
  subject: Subject,
  upTo: SQL,
): Promise<void> {
  await database
    .update(mentions)
    .set({ seenAt: sql`clock_timestamp()` })
    .where(
      and(
        eq(mentions.userId, actor.user.id),
        isNull(mentions.seenAt),
        inArray(
          mentions.messageId,
          database
            .select({ id: messages.id })
            .from(messages)
            .where(
              and(
                eq(messages.subjectKind, subject.kind),
                eq(messages.subjectId, subject.id),
                sql`(${messages.postedAt}, ${messages.id}) <= ${upTo}`,
              ),
            ),
        ),
      ),
    );
}
