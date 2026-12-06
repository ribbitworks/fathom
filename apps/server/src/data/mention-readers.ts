// SPDX-License-Identifier: Apache-2.0

// Who may be mentioned in a record's discussion: the active accounts holding a role that reads it.
// Part of the data access layer.

import {
  type Database,
  rolePermissions,
  roles,
  userRoles,
  users,
} from "@fathom/db";
import { readsDiscussionsOf } from "@fathom/shared";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { type Actor, actorWith, noAccount, roleAlone } from "../access.ts";
import type { Subject } from "./discussion-access.ts";
import { readDataClasses } from "./data-classes.ts";
import { shownRecord } from "./shown-records.ts";

const readsAsRole = async (
  database: Database,
  actor: Actor,
  { kind, id }: Subject,
): Promise<boolean> =>
  readsDiscussionsOf(actor, kind) &&
  (await shownRecord(database, roleAlone(actor), kind, id)) !== undefined;

// Actors whose permissions and classes are the same read the same pages.
const sameAs = (actor: Actor) =>
  JSON.stringify([actor.permissions, actor.dataClasses]);

// Active accounts among those given, or every one where none are given.
const activeAmong = (among: readonly string[] | undefined) =>
  and(
    isNull(users.deactivatedAt),
    among === undefined ? undefined : inArray(users.id, [...among]),
  );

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
  const answers = new Map<string, Promise<boolean>>();
  const readByRole = async (actor: Actor): Promise<boolean> => {
    const answer =
      answers.get(sameAs(actor)) ?? readsAsRole(database, actor, subject);
    answers.set(sameAs(actor), answer);
    return answer;
  };
  const reading: string[] = [];
  for (const [roleId, permissions] of byRole) {
    const role = actorWith(noAccount, permissions, roleId, dataClasses);
    if (await readByRole(role)) reading.push(roleId);
  }
  return { reading, readByRole };
}

// An account that may be mentioned, with the role it is shown by: its default role where that reads
// the discussion, or else the first by name that does.
export interface MentionableAccount {
  id: string;
  name: string;
  email: string;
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
      email: users.email,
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
