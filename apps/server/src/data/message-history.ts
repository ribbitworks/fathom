// SPDX-License-Identifier: Apache-2.0

// Which changes to messages the change history shows a reader, by the one rule for discussions.
// Part of the data access layer.

import {
  activities,
  changes,
  changeSets,
  customers,
  type Database,
  features,
  inChunks,
  milestones,
  people,
  plannedHires,
  projects,
  proposals,
  releases,
  releaseStreams,
} from "@fathom/db";
import {
  type ClassAccess,
  type DiscussedKind,
  discussedRecordTypes,
  readsDiscussionsOf,
} from "@fathom/shared";
import { and, eq, inArray, or } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Actor } from "../access.ts";
import type { StoredChange } from "./changes.ts";
import { type Subject, subjectsOf } from "./discussion-access.ts";
import { seenSets } from "./gone-sets.ts";
import { changesShownTo } from "./history-visibility.ts";

const subjectKey = ({ kind, id }: Subject) => `${kind} ${id}`;

// The changes to messages the history may show, and the record each message is on.
export interface MessageRule {
  subjects: ReadonlyMap<string, Subject>;
  shown: (row: Pick<StoredChange, "recordType" | "recordId">) => boolean;
}

// Where no rule was read, as for paths that never judge messages, none is shown.
export const noMessages: MessageRule = {
  subjects: new Map(),
  shown: (row) => row.recordType !== "message",
};

// Whether a change is shown, given the records whose discussions the actor reads now and the records
// gone since whose own entries the history shows them: any change but a message's, and a message's
// while the actor reads its kind's discussions and either reads its record's now or, for a record
// removed or discarded since, is shown that record's own entries.
export const messageShown =
  (
    access: ClassAccess,
    subjects: ReadonlyMap<string, Subject>,
    readsNow: ReadonlySet<string>,
    goneShown: ReadonlySet<string>,
  ) =>
  (row: Pick<StoredChange, "recordType" | "recordId">): boolean => {
    if (row.recordType !== "message") return true;
    const subject = subjects.get(row.recordId);
    return (
      subject !== undefined &&
      readsDiscussionsOf(access, subject.kind) &&
      (readsNow.has(subjectKey(subject)) || goneShown.has(subjectKey(subject)))
    );
  };

type WithId = PgTable & { id: PgColumn };

// The table each kind's records are kept in, whose rows are gone once removed.
const tableOf: Record<DiscussedKind, WithId> = {
  person: people,
  hire: plannedHires,
  feature: features,
  activity: activities,
  project: projects,
  proposal: proposals,
  customer: customers,
  milestone: milestones,
  release: releases,
  schedule: releaseStreams,
};

// The records given that are not in their table: removed, discarded, or only drafted to be added.
async function goneAmong(
  database: Pick<Database, "select">,
  subjects: readonly Subject[],
): Promise<Subject[]> {
  const kept = new Set<string>();
  for (const kind of new Set(subjects.map((subject) => subject.kind))) {
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    const table = tableOf[kind];
    const ids = subjects
      .filter((subject) => subject.kind === kind)
      .map(({ id }) => id);
    for (const chunk of inChunks(ids)) {
      const rows = await database
        .select({ id: table.id })
        .from(table)
        .where(inArray(table.id, chunk));
      for (const { id } of rows) kept.add(subjectKey({ kind, id: String(id) }));
    }
  }
  return subjects.filter((subject) => !kept.has(subjectKey(subject)));
}

// The changes to the records given as the history's filter passes them to the actor, before the
// history's own row rules judge them.
async function ownRows(
  database: Pick<Database, "select">,
  actor: Actor,
  subjects: readonly Subject[],
): Promise<StoredChange[]> {
  const rows: StoredChange[] = [];
  for (const chunk of inChunks([...subjects])) {
    const found = await database
      .select({ row: changes })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(
          or(
            ...chunk.map(({ kind, id }) =>
              and(
                // The kind is always one of the fixed kinds.
                // eslint-disable-next-line security/detect-object-injection
                eq(changes.recordType, discussedRecordTypes[kind]),
                eq(changes.recordId, id),
              ),
            ),
          ),
          changesShownTo(actor),
          seenSets(actor),
        ),
      );
    rows.push(...found.map(({ row }) => row));
  }
  return rows;
}

// The rule for the changes given: a message's change is shown to whoever reads its discussion now,
// at the class it needs now, which the history's row rules add, or, for a record gone since, to
// whoever the history's own rules, given as visibleAmong, show any of that record's own entries.
export async function readMessageRule(
  database: Database,
  actor: Actor,
  rows: readonly StoredChange[],
  reads: (subjects: readonly Subject[]) => Promise<ReadonlySet<Subject>>,
  visibleAmong: (
    rows: readonly StoredChange[],
  ) => Promise<readonly StoredChange[]>,
): Promise<MessageRule> {
  const subjects = await subjectsOf(
    database,
    rows
      .filter((row) => row.recordType === "message")
      .map((row) => row.recordId),
  );
  const judged = [
    ...new Map(
      [...subjects.values()]
        .filter((subject) => readsDiscussionsOf(actor, subject.kind))
        .map((subject) => [subjectKey(subject), subject] as const),
    ).values(),
  ];
  const read = await reads(judged);
  const readsNow = new Set(
    judged.filter((subject) => read.has(subject)).map(subjectKey),
  );
  const gone = await goneAmong(
    database,
    judged.filter((subject) => !readsNow.has(subjectKey(subject))),
  );
  const shownOwn =
    gone.length === 0
      ? []
      : await visibleAmong(await ownRows(database, actor, gone));
  const goneShown = new Set(
    gone
      .filter((subject) =>
        shownOwn.some(
          (row) =>
            row.recordId === subject.id &&
            row.recordType === discussedRecordTypes[subject.kind],
        ),
      )
      .map(subjectKey),
  );
  return {
    subjects,
    shown: messageShown(actor, subjects, readsNow, goneShown),
  };
}
