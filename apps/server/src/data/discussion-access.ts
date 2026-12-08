// SPDX-License-Identifier: Apache-2.0

// Who reads a record's discussion: the one rule every discussion route and the change history use.
// Part of the data access layer.

import { type Database, inChunks, messages } from "@fathom/db";
import {
  type DiscussedKind,
  discussedKindSchema,
  readsDiscussionsOf,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import {
  isId,
  type PageReads,
  shownRecord,
  shownRecords,
} from "./shown-records.ts";
import { readByPermissions } from "./permission-readers.ts";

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

// Whether the actor reads one record's discussion, by the same rule, reading that record alone.
export async function readsDiscussion(
  database: Database,
  actor: Actor,
  { kind, id }: Subject,
): Promise<boolean> {
  if (!isId(id) || !readsDiscussionsOf(actor, kind)) return false;
  const readBy = await readByPermissions(database, { kind, id });
  return readBy === undefined
    ? (await shownRecord(database, actor, kind, id)) !== undefined
    : readBy(actor);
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

// The same rule for many records at once, reading each kind's page once for all the reads it
// answers, such as every batch of one read of the change history, and sharing those reads with
// anything else the request reads, such as the records' names.
export function discussionReader(
  database: Database,
  actor: Actor,
  reads: PageReads = {},
): (subject: Subject) => Promise<boolean> {
  const pages = new Map<DiscussedKind, Promise<ReadonlySet<string>>>();
  const pageOf = (kind: DiscussedKind) => {
    const read = pages.get(kind) ?? shownRecords(database, actor, kind, reads);
    pages.set(kind, read);
    return read;
  };
  return async ({ kind, id }) =>
    readsDiscussionsOf(actor, kind) && (await pageOf(kind)).has(id);
}
