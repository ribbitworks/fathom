// SPDX-License-Identifier: Apache-2.0

// Who reads a live record, answered from permissions and classes alone where every page showing its
// kind is sure to show it, so neither a discussion's check nor its readers read any page. Part of
// the data access layer.

import {
  type Database,
  drafts,
  inChunks,
  milestones,
  people,
  plannedHires,
  privateChanges,
  releases,
  releaseStreams,
} from "@fathom/db";
import { type DiscussedKind, seesEmployment, isId } from "@fathom/shared";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notExists,
  sql,
  type SQL,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { type Actor, holdsAnyPermission } from "../access.ts";
import type { Subject } from "./discussion-access.ts";
import { listedToday } from "./listed-people.ts";
import { peopleReader, streamReaders } from "./page-reads.ts";
import {
  type ListedPlanKind,
  listedPlanKinds,
  seesPlanKind,
} from "./project-reads.ts";
import { idOf, kindOf } from "./records.ts";
import { seesReleases } from "./release-stream-view.ts";
import { readToday } from "./today.ts";

// Whether a role reads a record, answered from its permissions and classes alone.
export type ReadByRole = (actor: Actor) => boolean;

// For each of the records given that permissions answer for, by ID, who reads it.
type ReadsWithoutPage = (
  database: Database,
  ids: readonly string[],
) => Promise<Map<string, ReadByRole>>;

// No draft of the record, published or anyone's own, so it shows as it is live to every reader. A
// draft names its record by text.
const undrafted = (
  database: Database,
  recordType: string,
  id: PgColumn,
): SQL | undefined => {
  const named = sql`${id}::text`;
  return and(
    notExists(
      database
        .select({ id: drafts.recordId })
        .from(drafts)
        .where(
          and(eq(drafts.recordType, recordType), eq(drafts.recordId, named)),
        ),
    ),
    notExists(
      database
        .select({ id: privateChanges.recordId })
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            eq(privateChanges.recordId, named),
          ),
        ),
    ),
  );
};

// Those of the records given found in the table, each read by the same roles.
const readWhere = async (
  database: Database,
  table: PgTable,
  ids: readonly string[],
  where: SQL | undefined,
  readBy: ReadByRole,
): Promise<Map<string, ReadByRole>> => {
  const found = new Map<string, ReadByRole>();
  for (const chunk of inChunks([...ids])) {
    const rows = await database
      .select({ id: idOf(table) })
      .from(table)
      .where(and(inArray(idOf(table), chunk), where));
    for (const { id } of rows) found.set(String(id), readBy);
  }
  return found;
};

const seesStreams = (actor: Actor) => holdsAnyPermission(actor, streamReaders);
const seesPeople = (actor: Actor) => actor.permissions.includes(peopleReader);

// A live record of a kind listed on its own: every page showing its kind shows it.
const listedLive =
  (kind: ListedPlanKind): ReadsWithoutPage =>
  async (database, ids) =>
    readWhere(database, kindOf(kind).table, ids, undefined, (actor) =>
      seesPlanKind(actor, kind),
    );

// Who reads each kind's live records without their pages, where that is sure: a milestone is shown
// within its project, so only while no draft could move it to a feature, and a filled planned hire
// may give way to its person. Every schedule a release could be drafted into is listed.
const readsWithoutPage: Partial<Record<DiscussedKind, ReadsWithoutPage>> = {
  ...(Object.fromEntries(
    listedPlanKinds.map((kind) => [kind, listedLive(kind)]),
  ) as Record<ListedPlanKind, ReadsWithoutPage>),
  milestone: async (database, ids) =>
    readWhere(
      database,
      milestones,
      ids,
      and(
        isNotNull(milestones.projectId),
        undrafted(database, "milestone", milestones.id),
      ),
      (actor) => seesPlanKind(actor, "project"),
    ),
  schedule: async (database, ids) =>
    readWhere(database, releaseStreams, ids, undefined, seesStreams),
  release: async (database, ids) =>
    readWhere(
      database,
      releases,
      ids,
      undefined,
      (actor) => seesStreams(actor) && seesReleases(actor),
    ),
  hire: async (database, ids) =>
    readWhere(
      database,
      plannedHires,
      ids,
      isNull(plannedHires.filledBy),
      seesPeople,
    ),
  person: async (database, ids) => {
    const found = new Map<string, ReadByRole>();
    const today = await readToday(database);
    for (const chunk of inChunks([...ids])) {
      const rows = await database
        .select({
          id: people.id,
          startDate: people.startDate,
          endDate: people.endDate,
        })
        .from(people)
        .where(inArray(people.id, chunk));
      for (const { id, ...dates } of rows) {
        found.set(
          id,
          (actor) =>
            seesPeople(actor) &&
            listedToday(seesEmployment(actor), dates, today),
        );
      }
    }
    return found;
  },
};

// Who reads each of the records given that permissions answer for, by kind and ID, with one read
// for each kind.
export async function readByPermissions(
  database: Database,
  subjects: readonly Subject[],
): Promise<Map<DiscussedKind, Map<string, ReadByRole>>> {
  const answered = new Map<DiscussedKind, Map<string, ReadByRole>>();
  for (const kind of new Set(subjects.map((subject) => subject.kind))) {
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    const read = readsWithoutPage[kind];
    const ids = subjects
      .filter((subject) => subject.kind === kind && isId(subject.id))
      .map(({ id }) => id);
    if (read !== undefined && ids.length > 0) {
      answered.set(kind, await read(database, ids));
    }
  }
  return answered;
}
