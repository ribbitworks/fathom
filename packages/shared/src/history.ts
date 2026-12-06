// SPDX-License-Identifier: Apache-2.0

// The access history as users who may view it see it: who did what, when, and to whom, with
// details that hold no sensitive values, only which roles were involved, by name.

import { z } from "zod";
import { passwordSettingsSchema } from "./passwords.ts";

export const accessActionSchema = z.enum([
  "account-created",
  "roles-changed",
  // A user switched the role they act as, naming the role before and after.
  "role-switched",
  // A user signed in, naming the role the session started as.
  "signed-in",
  "name-changed",
  "email-changed",
  "password-reset",
  // A user changed their own password, giving their current one, or their own name.
  "password-changed",
  "own-name-changed",
  "account-deactivated",
  "account-reactivated",
  // Someone saw people's Personal or Confidential details, such as start and end dates. Recorded
  // at most once a day for each user, without naming whose, since a page shows many people at once.
  "personal-viewed",
  // Someone changed a person's Personal or Confidential details, naming the person to readers
  // who may see people.
  "personal-changed",
  // Someone changed the hiring plan, which is Confidential, without naming the planned hire.
  "hiring-plan-changed",
  // Someone saw the whole hiring plan. Recorded at most once a day for each user, as Personal
  // views are.
  "hiring-plan-viewed",
  // Someone saw planned reorganizations: People or the Org chart on a later day, people's coming
  // managers, or a person's planned managers. Recorded at most once a day for each user, as Personal
  // views are.
  "reorganizations-viewed",
  // Someone saw planned values, such as a promotion: People or the Org chart on a later day, people's
  // coming Position or Has reports, or a person's planned ones. Recorded at most once a day for each
  // user, as Personal views are.
  "planned-values-viewed",
  // Someone created a role, or changed a role's name, description, or what it grants, naming the
  // role and the permissions granted or withdrawn.
  "role-created",
  "role-changed",
  // Someone changed Fathom's time zone, naming the time zones before and after.
  "time-zone-changed",
  // Someone changed the password settings, naming them before and after.
  "password-settings-changed",
  // Someone moved a built-in detail, a list, or a column to another class, naming it and its class
  // before and after.
  "data-class-moved",
  // Someone exported a table holding Personal or Confidential data, naming the table and its
  // classified columns.
  "data-exported",
  // Someone opened a file from a Personal or Confidential column on a person, naming the person to
  // readers who may see people. Recorded at most once a day for each reader and person.
  "file-opened",
  // Someone read a person's discussion, kept in a class beyond General, naming the person to readers
  // who may see people. Recorded at most once a day for each reader and person.
  "discussion-read",
]);

export type AccessAction = z.infer<typeof accessActionSchema>;

export const historyDetailsSchema = z.object({
  // For an account created or given other roles: its default role's name then, and the one it had
  // before, with every role it holds then and before, by name. For a role switched: the role acted
  // as then and before. For a sign-in: the role the session started as. For a role created or
  // changed: its name then, any name it had before, and the permissions granted or withdrawn, as
  // stored, so a permission renamed since is still shown.
  role: z.string().optional(),
  previousRole: z.string().optional(),
  roles: z.array(z.string()).optional(),
  previousRoles: z.array(z.string()).optional(),
  previousName: z.string().optional(),
  granted: z.array(z.string()).optional(),
  withdrawn: z.array(z.string()).optional(),
  timeZone: z.string().optional(),
  previousTimeZone: z.string().optional(),
  passwords: passwordSettingsSchema.optional(),
  previousPasswords: passwordSettingsSchema.optional(),
  // For data moved to another class: what moved, as it was named then, and its classes, as stored.
  moved: z.string().optional(),
  dataClass: z.string().optional(),
  previousDataClass: z.string().optional(),
  // For an export: the table and its classified columns and details, as the server names them.
  exported: z.string().optional(),
  personalColumns: z.array(z.string()).optional(),
  confidentialColumns: z.array(z.string()).optional(),
});

export type HistoryDetails = z.infer<typeof historyDetailsSchema>;

// An account or person named in the history, whose name is null if it no longer exists.
// An account, or a person whose details changed. An account's email address, which signs it in,
// tells it from another with a name that looks the same; a person has none.
const personSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable().optional(),
});

// Entries can never be changed, so one recorded by another version of Fathom, with an action this
// version does not know, is shown as it was stored rather than refused.
export const historyEntrySchema = z.object({
  id: z.number(),
  occurredAt: z.iso.datetime({ offset: true }),
  // Null for the server's operators, such as when the account command created an account.
  actor: personSchema.nullable(),
  action: z.string(),
  // Null when the entry names no one, as when Personal details were viewed.
  subject: personSchema.nullable(),
  details: historyDetailsSchema,
});

export type HistoryEntry = z.infer<typeof historyEntrySchema>;

export const historyListSchema = z.object({
  entries: z.array(historyEntrySchema),
});
