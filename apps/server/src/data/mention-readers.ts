// SPDX-License-Identifier: Apache-2.0

// Who may be mentioned in a record's discussion: the active accounts holding a role that reads it.
// Part of the data access layer.

import {
  type Database,
  drafts,
  milestones,
  people,
  plannedHires,
  poolSize,
  releases,
  releaseStreams,
  rolePermissions,
  roles,
  userRoles,
  users,
} from "@fathom/db";
import {
  type DiscussedKind,
  readsDiscussionsOf,
  seesEmployment,
} from "@fathom/shared";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  notExists,
  type SQL,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  type Actor,
  actorWith,
  holdsAnyPermission,
  noAccount,
  roleAlone,
} from "../access.ts";
import type { Subject } from "./discussion-access.ts";
import { readDataClasses } from "./data-classes.ts";
import { listedToday } from "./listed-people.ts";
import { peopleReader, streamReaders } from "./page-reads.ts";
import {
  type ListedPlanKind,
  listedPlanKinds,
  seesPlanKind,
} from "./project-reads.ts";
import { idOf, kindOf } from "./records.ts";
import { seesReleases } from "./release-stream-view.ts";
import { isId, shownRecord } from "./shown-records.ts";
import { readToday } from "./today.ts";

// Whether a role reads a record, answered from its permissions and classes alone.
type ReadByRole = (actor: Actor) => boolean;

type ReadsWithoutPage = (
  database: Database,
  id: string,
) => Promise<ReadByRole | undefined>;

const undrafted = (database: Database, recordType: string, id: string) =>
  notExists(
    database
      .select({ id: drafts.recordId })
      .from(drafts)
      .where(and(eq(drafts.recordType, recordType), eq(drafts.recordId, id))),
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
  ...Object.fromEntries(
    listedPlanKinds.map((kind) => [kind, listedLive(kind)]),
  ),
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

const readByPermissions = async (
  database: Database,
  { kind, id }: Subject,
): Promise<ReadByRole | undefined> =>
  isId(id)
    ? // The kind is always one of the fixed kinds.
      // eslint-disable-next-line security/detect-object-injection
      readsWithoutPage[kind]?.(database, id)
    : undefined;

const readsAsRole = async (
  database: Database,
  actor: Actor,
  { kind, id }: Subject,
  readBy: ReadByRole | undefined,
): Promise<boolean> =>
  readsDiscussionsOf(actor, kind) &&
  (readBy === undefined
    ? (await shownRecord(database, roleAlone(actor), kind, id)) !== undefined
    : readBy(actor));

// Actors whose permissions and classes are the same read the same pages.
const sameAs = (actor: Actor) =>
  JSON.stringify([actor.permissions, actor.dataClasses]);

// Active accounts among those given, or every one where none are given.
const activeAmong = (among: readonly string[] | undefined) =>
  and(
    isNull(users.deactivatedAt),
    among === undefined ? undefined : inArray(users.id, [...among]),
  );

// How many roles' pages are read at once: fast enough for the @ list, while leaving half the
// database's connections to every other request.
export const rolesReadTogether = Math.floor(poolSize / 2);

// The roles an active account holds that read the discussion, each set of permissions read once,
// and whether a role reads it, answered from those reads where its permissions are the same.
async function readingRoles(
  database: Database,
  subject: Subject,
  among: readonly string[] | undefined,
) {
  const granted = await database
    .selectDistinct({
      roleId: roles.id,
      permission: rolePermissions.permission,
    })
    .from(roles)
    .innerJoin(userRoles, eq(userRoles.roleId, roles.id))
    .innerJoin(users, and(eq(users.id, userRoles.userId), activeAmong(among)))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id));
  const byRole = new Map<string, string[]>();
  for (const { roleId, permission } of granted) {
    const held = byRole.get(roleId) ?? [];
    if (permission !== null) held.push(permission);
    byRole.set(roleId, held);
  }
  const dataClasses = await readDataClasses(database);
  const readBy = await readByPermissions(database, subject);
  const answers = new Map<string, Promise<boolean>>();
  const readByRole = async (actor: Actor): Promise<boolean> => {
    // Kept before anything is awaited, so roles read together with the same permissions share it.
    const answer =
      answers.get(sameAs(actor)) ??
      readsAsRole(database, actor, subject, readBy);
    answers.set(sameAs(actor), answer);
    return answer;
  };
  const rolesHeld = [...byRole];
  const reading: string[] = [];
  for (let first = 0; first < rolesHeld.length; first += rolesReadTogether) {
    const reads = await Promise.all(
      rolesHeld
        .slice(first, first + rolesReadTogether)
        .map(async ([roleId, permissions]) =>
          (await readByRole(
            actorWith(noAccount, permissions, roleId, dataClasses),
          ))
            ? [roleId]
            : [],
        ),
    );
    reading.push(...reads.flat());
  }
  return { reading, readByRole };
}

// An account that may be mentioned, with the role it is shown by: its default role where that reads
// the discussion, or else the first by name that does.
export interface MentionableAccount {
  id: string;
  name: string;
  role: string;
}

// Those who read the discussion, among the accounts given, which saves reading the page as every
// role where only a few accounts are asked about.
export interface Readers {
  // The active accounts holding a role that reads the discussion, by name.
  accounts: MentionableAccount[];
  // Whether the actor's role alone reads it, not only through the actor's own draft.
  readByRole(actor: Actor): Promise<boolean>;
}

export async function readersOf(
  database: Database,
  subject: Subject,
  among?: readonly string[],
): Promise<Readers> {
  const { reading, readByRole } = await readingRoles(database, subject, among);
  if (reading.length === 0) return { accounts: [], readByRole };
  const held = await database
    .select({
      id: users.id,
      name: users.name,
      role: roles.name,
    })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(inArray(userRoles.roleId, reading), activeAmong(among)))
    .orderBy(
      asc(users.name),
      asc(users.id),
      desc(userRoles.isDefault),
      asc(roles.name),
    );
  const readers = new Map<string, MentionableAccount>();
  for (const reader of held) {
    if (!readers.has(reader.id)) readers.set(reader.id, reader);
  }
  return { accounts: [...readers.values()], readByRole };
}
