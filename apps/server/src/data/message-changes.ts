// SPDX-License-Identifier: Apache-2.0

// Changes to messages: posting, editing, deleting and undoing them, and moving a filled hire's
// discussion. Part of the data access layer.

import {
  changeSets,
  changes,
  type Database,
  discussionReads,
  messages,
  plannedHires,
} from "@fathom/db";
import {
  dayLimitProblem,
  discussedKindSchema,
  discussionClass,
  messageProblem,
  mentionsIn,
} from "@fathom/shared";
import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Actor } from "../access.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../errors.ts";
import {
  type Change,
  recordChanges,
  type StoredChange,
  type Transaction,
} from "./changes.ts";
import {
  noDiscussion,
  noMessage,
  requireDiscussion,
  type Subject,
} from "./discussion-access.ts";
import { checkMentions, keepMentions, mentionedBy } from "./mention-changes.ts";
import { isId } from "./shown-records.ts";
import { readTimeZone, startOfToday } from "./today.ts";
import { changedSince, onlyMakerUndoes, reversed } from "./undo-records.ts";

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

const refuseProblem = (body: string) => {
  const problem = messageProblem(body);
  if (problem !== undefined) throw new BadRequestError(problem);
};

// A change to a message's words, at the class its discussion needs now.
const wordsChanged = (
  actor: Actor,
  subject: Subject,
  messageId: string,
  action: Change["action"],
  oldValue: string | null,
  newValue: string | null,
): Change => ({
  recordType: "message",
  recordId: messageId,
  action,
  field: "body",
  tier: discussionClass(actor.dataClasses, subject.kind),
  oldValue,
  newValue,
});

// Makes a change to messages in a transaction of its own, counted toward the day's limit.
async function changingMessages<T>(
  database: Database,
  actor: Actor,
  change: (transaction: Transaction) => Promise<T>,
): Promise<T> {
  const timeZone = await readTimeZone(database);
  return database.transaction(async (transaction) => {
    await refuseOverDayLimit(transaction, actor, timeZone);
    return change(transaction);
  });
}

// A planned hire's discussion, locked until the transaction ends: shared by posts to it, and held
// alone by an approval that may fill it, so a post either lands before the discussion moves or finds
// the hire filled. A lock on its ID rather than its row, since a hire drafted to be added has none.
export async function lockHireDiscussion(
  transaction: Transaction,
  hireId: string,
  by: "post" | "approval",
): Promise<void> {
  const key = sql`hashtextextended(${`fathom.hire-discussion:${hireId}`}, 0)`;
  await transaction.execute(
    by === "post"
      ? sql`SELECT pg_advisory_xact_lock_shared(${key})`
      : sql`SELECT pg_advisory_xact_lock(${key})`,
  );
}

// Refuses a post to a planned hire filled since the rule was checked, whose discussion has moved to
// the person who fills it.
async function refuseFilledHire(
  transaction: Transaction,
  { kind, id }: Subject,
): Promise<void> {
  if (kind !== "hire") return;
  await lockHireDiscussion(transaction, id, "post");
  const [filled] = await transaction
    .select({ id: plannedHires.id })
    .from(plannedHires)
    .where(and(eq(plannedHires.id, id), isNotNull(plannedHires.filledBy)));
  if (filled !== undefined) throw new NotFoundError(noDiscussion);
}

// Posts a message to a discussion the actor reads, and answers its change set.
export async function postMessage(
  database: Database,
  actor: Actor,
  subject: Subject,
  body: string,
): Promise<string | null> {
  refuseProblem(body);
  await requireDiscussion(database, actor, subject);
  const named = await checkMentions(database, actor, subject, body);
  return changingMessages(database, actor, async (transaction) => {
    await refuseFilledHire(transaction, subject);
    const id = randomUUID();
    await transaction.insert(messages).values({
      id,
      subjectKind: subject.kind,
      subjectId: subject.id,
      authorId: actor.user.id,
      body,
    });
    await keepMentions(transaction, id, named);
    return recordChanges(transaction, actor, [
      wordsChanged(actor, subject, id, "created", null, body),
    ]);
  });
}

interface StoredMessage {
  subject: Subject;
  authorId: string;
  // Null once deleted.
  body: string | null;
}

// A message, or, given its subject, the message only while it is still about that record, locked
// until the transaction ends, so two changes to it at once are made one after the other.
async function readMessage(
  reader: Pick<Database, "select">,
  messageId: string,
  locked?: Subject,
): Promise<StoredMessage | undefined> {
  const query = reader
    .select({
      kind: messages.subjectKind,
      id: messages.subjectId,
      authorId: messages.authorId,
      body: messages.body,
    })
    .from(messages)
    .where(
      and(
        eq(messages.id, messageId),
        locked && eq(messages.subjectKind, locked.kind),
        locked && eq(messages.subjectId, locked.id),
      ),
    );
  const [found] = await (locked ? query.for("update") : query);
  return (
    found && {
      // The database's check keeps every row to the discussed kinds.
      subject: { kind: discussedKindSchema.parse(found.kind), id: found.id },
      authorId: found.authorId,
      body: found.body,
    }
  );
}

// The actor's own message, not deleted; another's, or one deleted or missing, is refused as missing.
function ownMessage(
  actor: Actor,
  found: StoredMessage | undefined,
): { subject: Subject; body: string } {
  const body = found?.body ?? null;
  if (found?.authorId !== actor.user.id || body === null) {
    throw new NotFoundError(noMessage);
  }
  return { subject: found.subject, body };
}

// The record the actor's own message is about, while they read its discussion. The one rule reads
// the reader's pages, so it is checked before the transaction, never in it, as is anything else the
// change first needs checked.
async function ownMessageSubject(
  database: Database,
  actor: Actor,
  messageId: string,
): Promise<Subject> {
  const { subject } = ownMessage(
    actor,
    isId(messageId) ? await readMessage(database, messageId) : undefined,
  );
  await requireDiscussion(database, actor, subject);
  return subject;
}

// Changes the actor's own message, locked, refused as missing if it has moved to another record
// since its discussion was checked.
const changingOwnMessage = async (
  database: Database,
  actor: Actor,
  messageId: string,
  subject: Subject,
  change: (
    transaction: Transaction,
    message: { subject: Subject; body: string },
  ) => Promise<string | null>,
): Promise<string | null> =>
  changingMessages(database, actor, async (transaction) =>
    change(
      transaction,
      ownMessage(actor, await readMessage(transaction, messageId, subject)),
    ),
  );

export async function editMessage(
  database: Database,
  actor: Actor,
  messageId: string,
  body: string,
): Promise<string | null> {
  refuseProblem(body);
  const subject = await ownMessageSubject(database, actor, messageId);
  const named = await checkMentions(
    database,
    actor,
    subject,
    body,
    await mentionedBy(database, messageId),
  );
  return changingOwnMessage(
    database,
    actor,
    messageId,
    subject,
    async (transaction, { body: before }) => {
      if (before === body) return null;
      await transaction
        .update(messages)
        .set({ body, editedAt: sql`clock_timestamp()` })
        .where(eq(messages.id, messageId));
      await keepMentions(transaction, messageId, named);
      return recordChanges(transaction, actor, [
        wordsChanged(actor, subject, messageId, "changed", before, body),
      ]);
    },
  );
}

// Deletes a message, keeping its row and place; its words stay only in the change history.
export async function deleteMessage(
  database: Database,
  actor: Actor,
  messageId: string,
): Promise<string | null> {
  const subject = await ownMessageSubject(database, actor, messageId);
  return changingOwnMessage(
    database,
    actor,
    messageId,
    subject,
    async (transaction, { body: before }) => {
      await transaction
        .update(messages)
        .set({ body: null, deletedAt: sql`clock_timestamp()` })
        .where(eq(messages.id, messageId));
      return recordChanges(transaction, actor, [
        wordsChanged(actor, subject, messageId, "deleted", before, null),
      ]);
    },
  );
}

// The message's words a change undone puts back, and how its row records that: a post undone
// deletes the message, and a deletion undone puts its words back from the history.
const undoneWords = (change: StoredChange) => {
  const words = typeof change.oldValue === "string" ? change.oldValue : null;
  if (words === null) {
    return { body: null, deletedAt: sql`clock_timestamp()` };
  }
  return change.action === "deleted"
    ? { body: words, deletedAt: null }
    : { body: words, editedAt: sql`clock_timestamp()` };
};

// Undoes a post, edit or deletion for its author, while they still read its discussion, as long as
// nothing has changed the message since, nor moved it to another record.
export async function undoMessageChange(
  database: Database,
  actor: Actor,
  change: StoredChange,
): Promise<string | null> {
  // A message's row is never removed, only emptied, so its change set finds it.
  const [made] = await database
    .select({
      madeBy: changeSets.madeBy,
      kind: messages.subjectKind,
      id: messages.subjectId,
    })
    .from(changeSets)
    .innerJoin(messages, eq(messages.id, change.recordId))
    .where(eq(changeSets.id, change.changeSetId));
  if (made?.madeBy !== actor.user.id) {
    throw new ForbiddenError(onlyMakerUndoes);
  }
  // The database's check keeps every row to the discussed kinds.
  const subject = { kind: discussedKindSchema.parse(made.kind), id: made.id };
  await requireDiscussion(database, actor, subject);
  return changingMessages(database, actor, async (transaction) => {
    const unmoved = await readMessage(transaction, change.recordId, subject);
    const later = await transaction.$count(
      changes,
      and(
        eq(changes.recordType, "message"),
        eq(changes.recordId, change.recordId),
        sql`${changes.id} > ${change.id}`,
      ),
    );
    if (unmoved === undefined || later > 0) {
      throw new ConflictError(changedSince);
    }
    const undoing = reversed([change]).map((reverse) => ({
      ...reverse,
      tier: discussionClass(actor.dataClasses, subject.kind),
    }));
    const words = undoneWords(change);
    await transaction
      .update(messages)
      .set(words)
      .where(eq(messages.id, change.recordId));
    // Words put back bring back the mentions they name; a message deleted keeps its own.
    if (words.body !== null) {
      await keepMentions(transaction, change.recordId, mentionsIn(words.body));
    }
    return recordChanges(
      transaction,
      actor,
      undoing,
      "edit",
      undefined,
      undefined,
      change.changeSetId,
    );
  });
}

// Moves a planned hire's discussion to the person who fills it, with how far each reader had read
// it, so it stays with the record that holds the hire's details.
export async function moveHireDiscussion(
  transaction: Transaction,
  hireId: string,
  personId: string,
): Promise<void> {
  await transaction
    .update(messages)
    .set({ subjectKind: "person", subjectId: personId })
    .where(
      and(eq(messages.subjectKind, "hire"), eq(messages.subjectId, hireId)),
    );
  const ofHire = and(
    eq(discussionReads.subjectKind, "hire"),
    eq(discussionReads.subjectId, hireId),
  );
  await transaction
    .insert(discussionReads)
    .select(
      transaction
        .select({
          userId: discussionReads.userId,
          subjectKind: sql<string>`'person'`.as("subject_kind"),
          subjectId: sql<string>`${personId}::uuid`.as("subject_id"),
          readAt: discussionReads.readAt,
        })
        .from(discussionReads)
        .where(ofHire),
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
  await transaction.delete(discussionReads).where(ofHire);
}
