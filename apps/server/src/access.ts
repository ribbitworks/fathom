// SPDX-License-Identifier: Apache-2.0

// What a user's active role lets them do, and the checks the data access layer makes, with the
// starting roles for tests and seed data that don't read the database.

import type {
  ClassifiedField,
  ClassifiedView,
  DataClasses,
  Permission,
  Role,
  Tier,
} from "@fathom/shared";
import {
  changesField,
  holdsAny,
  changesHiringPlan,
  defaultClasses,
  editsClass,
  roleSchema,
  seesClass,
  seesHiringPlan,
  startingRoles,
  tierSchema,
  whyMissing,
  withImplied,
} from "@fathom/shared";
import { ForbiddenError } from "./errors.ts";

export interface SignedInUser {
  id: string;
  name: string;
  email: string;
}

// Who is making a request, the role they act as, what it lets them do, and the classes the
// organization keeps its built-in details in, which decide what those permissions reach. The role is
// null for an actor made without reading the database, as for tests.
export interface Actor {
  user: SignedInUser;
  roleId: string | null;
  permissions: Permission[];
  dataClasses: DataClasses;
}

// An actor whose active role grants the permissions given, as read from the database. A permission
// the server does not know grants nothing, rather than being trusted.
export function actorWith(
  user: SignedInUser,
  grantedPermissions: readonly string[],
  roleId: string | null = null,
  dataClasses: DataClasses = defaultClasses,
): Actor {
  return {
    user,
    roleId,
    permissions: withImplied(grantedPermissions).sort(),
    dataClasses,
  };
}

// A reader holding no account's unpublished changes, so a record shown only through someone's own
// draft reads as unshown to them. No account has this ID, since every account's is a UUID.
export const noAccount: SignedInUser = {
  id: "fathom:no-account",
  name: "",
  email: "",
};

// The actor's role alone, without the actor's own drafts.
export const roleAlone = (actor: Actor): Actor => ({
  ...actor,
  user: noAccount,
});

// An actor holding a starting role as Fathom first grants it, for tests and seed data.
export function actorFor(user: SignedInUser, role: Role): Actor {
  // The role is always one of the fixed roles.
  // eslint-disable-next-line security/detect-object-injection
  return actorWith(user, startingRoles[role].permissions);
}

// The starting roles that grant a permission.
export function rolesGranting(permission: Permission): Role[] {
  return roleSchema.options.filter((role) =>
    actorFor({ id: "", name: "", email: "" }, role).permissions.includes(
      permission,
    ),
  );
}

export function requirePermission(actor: Actor, permission: Permission): void {
  requireAnyPermission(actor, [permission]);
}

export const holdsAnyPermission = (
  actor: Actor,
  permissions: readonly Permission[],
): boolean => holdsAny(actor.permissions, permissions);

// Allows an actor whose roles grant at least one of the permissions.
export function requireAnyPermission(
  actor: Actor,
  permissions: readonly Permission[],
): void {
  if (!holdsAnyPermission(actor, permissions)) throw new ForbiddenError();
}

// What lets a user see and change some data: its tier, or, for the hiring plan's own details, the
// hiring plan's permissions with its class, since the hiring plan is a permission area of its own.
export type Sensitivity = Tier | "hiring-plan";

// Whether a user sees and changes data of a class beyond General.
const classAccess = (dataClass: Exclude<Tier, "general">) => ({
  sees: (actor: Actor) => seesClass(actor.permissions, dataClass),
  edits: (actor: Actor) => editsClass(actor.permissions, dataClass),
});

// Whether a user sees and changes data of each sensitivity. General people data comes with seeing
// and editing people. Every sensitivity must be listed, which the compiler checks.
const sensitivityAccess: Record<
  Sensitivity,
  { sees: (actor: Actor) => boolean; edits: (actor: Actor) => boolean }
> = {
  general: {
    sees: (actor) => actor.permissions.includes("people:view"),
    edits: (actor) => actor.permissions.includes("people:edit"),
  },
  personal: classAccess("personal"),
  confidential: classAccess("confidential"),
  "hiring-plan": { sees: seesHiringPlan, edits: changesHiringPlan },
};

const accessOf = (sensitivity: Sensitivity) =>
  // The sensitivity is always one of the fixed sensitivities listed above.
  // eslint-disable-next-line security/detect-object-injection
  sensitivityAccess[sensitivity];

// A tier as stored, or, for one the server no longer knows, the most sensitive, rather than trusted.
export const storedTier = (value: unknown): Tier =>
  tierSchema.catch("confidential").parse(value);

// The tier of a sensitivity's data: for the hiring plan, the class the organization keeps it in.
export const tierOfSensitivity =
  (dataClasses: DataClasses) =>
  (sensitivity: Sensitivity): Tier =>
    sensitivity === "hiring-plan" ? dataClasses.hiringPlan : sensitivity;

export { mostSensitive } from "@fathom/shared";

export const seesSensitivity = (
  actor: Actor,
  sensitivity: Sensitivity,
): boolean => accessOf(sensitivity).sees(actor);

// People's Start shows planned hires' target dates, part of the hiring plan, to a reader who sees the
// plan but not people's start dates, so it keeps its place for them too.
export const seesHiresStart = (actor: Actor, key: string): boolean =>
  key === "startDate" && seesSensitivity(actor, "hiring-plan");

// Refuses changing a built-in detail to an actor who cannot see and change its class.
export function requireFieldEdit(actor: Actor, field: ClassifiedField): void {
  if (!changesField(actor, field)) throw new ForbiddenError();
}

export function requireSensitivityEdit(
  actor: Actor,
  sensitivity: Sensitivity,
): void {
  if (!accessOf(sensitivity).edits(actor)) throw new ForbiddenError();
}

// Refuses a page or view the actor's role does not see every class of data for, saying why.
export function requireView(actor: Actor, view: ClassifiedView): void {
  const why = whyMissing(view, actor);
  if (why !== undefined) throw new ForbiddenError(why);
}
