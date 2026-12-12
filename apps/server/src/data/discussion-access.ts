// SPDX-License-Identifier: Apache-2.0

// Who reads a record's discussion: the one rule every discussion route and the change history use.
// Part of the data access layer.

import { type Database, inChunks, messages } from "@fathom/db";
import {
  type DiscussedKind,
  discussedKindSchema,
  readsDiscussionsOf,
  isId,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import { shownRecords } from "./shown-records.ts";
import { type ReadByRole, readByPermissions } from "./permission-readers.ts";

export const noDiscussion = "There is no such discussion";

export const noMessage = "There is no such message";

export interface Subject {
  kind: DiscussedKind;
  id: string;
}

// The one rule: a discussion is read and written by whoever is shown its record now, with the
// class its kind's discussions need. Anything else is answered as a discussion that isn't there.
// Permissions alone answer for a live record whose page is sure to show it.
export async function requireDiscussion(
  database: Database,
  actor: Actor,
  subject: Subject,
): Promise<void> {
  if (!(await readsDiscussion(database, actor, subject))) {
    throw new NotFoundError(noDiscussion);
  }
}

// The rule for one actor, given who reads the record where permissions answer for it, and else
// whether its page shows it.
export const readsByRule = async (
  actor: Actor,
  kind: DiscussedKind,
  readBy: ReadByRole | undefined,
  shownOnPage: () => Promise<boolean>,
): Promise<boolean> =>
  readsDiscussionsOf(actor, kind) &&
  (readBy === undefined ? shownOnPage() : readBy(actor));

// Whether the actor reads one record's discussion.
export async function readsDiscussion(
  database: Database,
  actor: Actor,
  subject: Subject,
): Promise<boolean> {
  return (
    isId(subject.id) &&
    (await discussionReader(database, actor)([subject])).has(subject)
  );
}

// The record each message given is about, for those still in the database.
export async function subjectsOf(
  database: Pick<Database, "select">,
  messageIds: readonly string[],
): Promise<Map<string, Subject>> {
  const found = new Map<string, Subject>();
  for (const chunk of inChunks([...new Set(messageIds)])) {
    const rows = await database
      .select({
        id: messages.id,
        kind: messages.subjectKind,
        subjectId: messages.subjectId,
      })
      .from(messages)
      .where(inArray(messages.id, chunk));
    for (const { id, kind, subjectId } of rows) {
      // The database's check keeps every row to the discussed kinds.
      found.set(id, { kind: discussedKindSchema.parse(kind), id: subjectId });
    }
  }
  return found;
}

// The rule for many records at once: those given whose discussions the actor reads. Permissions
// answer with one read for each kind, and a kind's page is read once for every record they can't
// answer for, however many times the reader is asked.
export function discussionReader(
  database: Database,
  actor: Actor,
): (subjects: readonly Subject[]) => Promise<ReadonlySet<Subject>> {
  const pages = new Map<DiscussedKind, Promise<ReadonlySet<string>>>();
  const pageOf = (kind: DiscussedKind) => {
    const read = pages.get(kind) ?? shownRecords(database, actor, kind);
    pages.set(kind, read);
    return read;
  };
  return async (subjects) => {
    const judged = subjects.filter(({ kind }) =>
      readsDiscussionsOf(actor, kind),
    );
    const answered = await readByPermissions(database, judged);
    const read = await Promise.all(
      judged.map(async (subject) =>
        (await readsByRule(
          actor,
          subject.kind,
          answered.get(subject.kind)?.get(subject.id),
          async () => (await pageOf(subject.kind)).has(subject.id),
        ))
          ? [subject]
          : [],
      ),
    );
    return new Set(read.flat());
  };
}
