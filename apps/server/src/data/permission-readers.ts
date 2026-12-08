// SPDX-License-Identifier: Apache-2.0

// Who reads a live record, answered from permissions and classes alone where every page showing its
// kind is sure to show it, so neither a discussion's check nor its readers read any page. Part of
// the data access layer.

import {
  type Database,
  drafts,
  milestones,
  people,
  plannedHires,
  privateChanges,
  releases,
  releaseStreams,
} from "@fathom/db";
import { type DiscussedKind, seesEmployment } from "@fathom/shared";
import { and, eq, isNotNull, isNull, notExists, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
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
import { isId } from "./shown-records.ts";
import { readToday } from "./today.ts";

// Whether a role reads a record, answered from its permissions and classes alone.
export type ReadByRole = (actor: Actor) => boolean;

type ReadsWithoutPage = (
  database: Database,
  id: string,
) => Promise<ReadByRole | undefined>;

// No draft of the record, published or anyone's own, so it shows as it is live to every reader.
const undrafted = (database: Database, recordType: string, id: string) =>
  and(
    notExists(
      database
        .select({ id: drafts.recordId })
        .from(drafts)
        .where(and(eq(drafts.recordType, recordType), eq(drafts.recordId, id))),
    ),
    notExists(
      database
        .select({ id: privateChanges.recordId })
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            eq(privateChanges.recordId, id),
          ),
        ),
    ),
  );

const readWhere = async (
  database: Database,
  table: PgTable,
  where: SQL | undefined,
  readBy: ReadByRole,
): Promise<ReadByRole | undefined> =>
  (
    await database
      .select({ id: idOf(table) })
      .from(table)
      .where(where)
      .limit(1)
  ).length > 0
    ? readBy
    : undefined;

const seesStreams = (actor: Actor) => holdsAnyPermission(actor, streamReaders);
const seesPeople = (actor: Actor) => actor.permissions.includes(peopleReader);

// A live record of a kind listed on its own: every page showing its kind shows it.
const listedLive =
  (kind: ListedPlanKind): ReadsWithoutPage =>
  async (database, id) =>
    readWhere(
      database,
      kindOf(kind).table,
      eq(idOf(kindOf(kind).table), id),
      (actor) => seesPlanKind(actor, kind),
    );

// Who reads each kind's live records without their pages, where that is sure: a milestone is shown
// within its project, so only while no draft could move it to a feature, and a filled planned hire
// may give way to its person. Every schedule a release could be drafted into is listed.
const readsWithoutPage: Partial<Record<DiscussedKind, ReadsWithoutPage>> = {
  ...(Object.fromEntries(
    listedPlanKinds.map((kind) => [kind, listedLive(kind)]),
  ) as Record<ListedPlanKind, ReadsWithoutPage>),
  milestone: async (database, id) =>
    readWhere(
      database,
      milestones,
      and(
        eq(milestones.id, id),
        isNotNull(milestones.projectId),
        undrafted(database, "milestone", id),
      ),
      (actor) => seesPlanKind(actor, "project"),
    ),
  schedule: async (database, id) =>
    readWhere(database, releaseStreams, eq(releaseStreams.id, id), seesStreams),
  release: async (database, id) =>
    readWhere(
      database,
      releases,
      eq(releases.id, id),
      (actor) => seesStreams(actor) && seesReleases(actor),
    ),
  hire: async (database, id) =>
    readWhere(
      database,
      plannedHires,
      and(eq(plannedHires.id, id), isNull(plannedHires.filledBy)),
      seesPeople,
    ),
  person: async (database, id) => {
    const [dates] = await database
      .select({ startDate: people.startDate, endDate: people.endDate })
      .from(people)
      .where(eq(people.id, id));
    if (dates === undefined) return undefined;
    const today = await readToday(database);
    return (actor) =>
      seesPeople(actor) && listedToday(seesEmployment(actor), dates, today);
  },
};

export const readByPermissions = async (
  database: Database,
  { kind, id }: Subject,
): Promise<ReadByRole | undefined> =>
  isId(id)
    ? // The kind is always one of the fixed kinds.
      // eslint-disable-next-line security/detect-object-injection
      readsWithoutPage[kind]?.(database, id)
    : undefined;
