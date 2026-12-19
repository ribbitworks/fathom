// SPDX-License-Identifier: Apache-2.0

// Development accounts, one for each persona in docs/product/brief.md, holding its role, and the
// accounts of the seed's own roles: seeding them, and removing the seed data, which deactivates them.
// Development only.

import {
  accountSettings,
  type Database,
  lastViews,
  rolePermissions,
  roles as roleTable,
  users,
} from "@fathom/db";
import { type Actor, actorFor, actorWith } from "@fathom/server/access";
import { createAccount, setAccountActive } from "@fathom/server/accounts";
import type { Auth } from "@fathom/server/auth";
import { findStartingRole } from "@fathom/server/roles";
import {
  type Permission,
  permissionSchema,
  type Role,
  roleSchema,
} from "@fathom/shared";
import { and, inArray, isNull, sql } from "drizzle-orm";

// The email domain of the seeded accounts.
export const accountDomain = "fathom.test";

// The seed's own roles, which are not starting roles: they have no key, and a Fathom set up without
// the seed data does not have them.
export const seedRoles = {
  superuser: {
    name: "Superuser",
    description:
      "Grants every permission, for trying anything in development. Only the seed data has this role.",
    permissions: permissionSchema.options,
  },
  // Every starting role sees People, so this one shows what a reader who can't is shown, such as a
  // key naming a planned hire.
  "plan-viewer": {
    name: "Plan Viewer",
    description:
      "Sees the plan, features and releases, but not People. Only the seed data has this role.",
    permissions: ["plan:view", "features:view"],
  },
} as const satisfies Record<
  string,
  { name: string; description: string; permissions: readonly Permission[] }
>;

export type SeedRole = keyof typeof seedRoles;

export const isSeedRole = (role: Role | SeedRole): role is SeedRole =>
  Object.hasOwn(seedRoles, role);

export interface PersonaAccount {
  name: string;
  email: string;
  // A starting role, or one of the seed's own, which is the account's default.
  role: Role | SeedRole;
  // The other starting roles the account holds, if any.
  otherRoles?: readonly Role[];
}

export const personaAccounts: readonly PersonaAccount[] = [
  {
    name: "Product Manager",
    email: `product.manager@${accountDomain}`,
    role: "product-manager",
  },
  {
    name: "Project Manager",
    email: `project.manager@${accountDomain}`,
    role: "project-manager",
  },
  {
    name: "Engineering Manager",
    email: `engineering.manager@${accountDomain}`,
    role: "engineering-manager",
  },
  {
    name: "Feature Lead",
    email: `feature.lead@${accountDomain}`,
    role: "feature-lead",
    otherRoles: ["engineering-manager"],
  },
  {
    name: "Engineering Director",
    email: `engineering.director@${accountDomain}`,
    role: "engineering-director",
  },
  {
    name: "Engineering Operations Manager",
    email: `engineering.operations.manager@${accountDomain}`,
    role: "workforce-administrator",
  },
  // A second account for the same persona, so the seed data can show a draft that two people
  // changed.
  {
    name: "Second Engineering Operations Manager",
    email: `engineering.operations.manager.2@${accountDomain}`,
    role: "workforce-administrator",
  },
  {
    name: "Executive",
    email: `executive@${accountDomain}`,
    role: "executive",
  },
  {
    name: "Team Member",
    email: `team.member@${accountDomain}`,
    role: "team-member",
  },
  {
    name: "Fathom Administrator",
    email: `fathom.administrator@${accountDomain}`,
    role: "administrator",
  },
  {
    name: "Plan Viewer",
    email: `plan.viewer@${accountDomain}`,
    role: "plan-viewer",
  },
  {
    name: "Superuser",
    email: `superuser@${accountDomain}`,
    role: "superuser",
    otherRoles: roleSchema.options,
  },
];

// What a persona account may do, as its role first grants it, for seed data made as that persona.
export function personaActor(
  user: Actor["user"],
  role: PersonaAccount["role"],
): Actor {
  return isSeedRole(role)
    ? // The role is always one of the seed's own.
      // eslint-disable-next-line security/detect-object-injection
      actorWith(user, seedRoles[role].permissions)
    : actorFor(user, role);
}

// A seed role's ID, made with its permissions if it is missing. Found by its name, whatever its case,
// as role names are unique.
async function seedRoleId(database: Database, role: SeedRole): Promise<string> {
  // The role is always one of the seed's own.
  // eslint-disable-next-line security/detect-object-injection
  const { permissions, ...row } = seedRoles[role];
  const byName = sql`lower(${roleTable.name}) = lower(${row.name})`;
  const [found] = await database
    .select({ id: roleTable.id })
    .from(roleTable)
    .where(byName);
  if (found !== undefined) return found.id;
  return database.transaction(async (transaction) => {
    const [added] = await transaction
      .insert(roleTable)
      .values(row)
      .returning({ id: roleTable.id });
    const id = String(added?.id);
    await transaction
      .insert(rolePermissions)
      .values(permissions.map((permission) => ({ roleId: id, permission })));
    return id;
  });
}

async function roleIdOf(
  database: Database,
  role: PersonaAccount["role"],
): Promise<string> {
  return isSeedRole(role)
    ? seedRoleId(database, role)
    : findStartingRole(database, role);
}

function emails(accounts: readonly PersonaAccount[]): string[] {
  return accounts.map(({ email }) => email);
}

// Creates the accounts that are missing and reactivates those removed before, through the server's
// own account code, recording each in the access history as done by the server's operators. An
// account already there keeps its password. Returns the addresses it created or reactivated.
export async function seedAccounts(
  auth: Auth,
  database: Database,
  password: string,
  accounts: readonly PersonaAccount[] = personaAccounts,
): Promise<string[]> {
  const existing = await database
    .select({
      id: users.id,
      email: users.email,
      deactivatedAt: users.deactivatedAt,
    })
    .from(users)
    .where(inArray(users.email, emails(accounts)));
  const done: string[] = [];
  for (const account of accounts) {
    const found = existing.find(({ email }) => email === account.email);
    if (found === undefined) {
      const roleId = await roleIdOf(database, account.role);
      const others = await Promise.all(
        (account.otherRoles ?? []).map((role) => roleIdOf(database, role)),
      );
      await createAccount(
        auth,
        database,
        {
          name: account.name,
          email: account.email,
          password,
          roleId,
          roleIds: [roleId, ...others],
          // Its Fathom Administrator may follow the one the operators' command made.
          nameShared: true,
        },
        null,
      );
      done.push(account.email);
    } else if (found.deactivatedAt !== null) {
      await setAccountActive(auth, database, found.id, true, null);
      done.push(account.email);
    }
  }
  return done;
}

// Deactivates the active seeded accounts and signs them out, through the server's own account code,
// recording each in the access history as done by the server's operators, and forgets the views
// every seeded account last showed and its settings, such as the sidebar's folds. Returns the
// addresses it deactivated, in the order of the accounts.
export async function unseedAccounts(
  auth: Auth,
  database: Database,
  accounts: readonly PersonaAccount[] = personaAccounts,
): Promise<string[]> {
  const seeded = database
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.email, emails(accounts)));
  await database.delete(lastViews).where(inArray(lastViews.userId, seeded));
  await database
    .delete(accountSettings)
    .where(inArray(accountSettings.userId, seeded));
  const active = await database
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(
      and(inArray(users.email, emails(accounts)), isNull(users.deactivatedAt)),
    );
  const done: string[] = [];
  for (const account of accounts) {
    const found = active.find(({ email }) => email === account.email);
    if (found === undefined) continue;
    await setAccountActive(auth, database, found.id, false, null);
    done.push(account.email);
  }
  return done;
}
