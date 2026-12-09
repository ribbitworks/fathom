// SPDX-License-Identifier: Apache-2.0

// The settings an account keeps for itself on the server, such as the sidebar's folded sections
// and the order of a discussion's messages, as they are sent and changed.

import { z } from "zod";

// The sidebar's sections, in its order, by the keys their folds are kept under.
export const sidebarSections = [
  "plan",
  "people",
  "mine",
  "administration",
  "history",
  "help",
] as const;

export const sidebarSectionSchema = z.enum(sidebarSections);

export type SidebarSection = z.infer<typeof sidebarSectionSchema>;

// The longest page key kept, ample for a page's address or id, so a row can't grow without limit.
const longestPageKey = 200;

// A page in a section of the sidebar, by the key its entry is shown under.
const pageKeySchema = z.string().min(1).max(longestPageKey);

export const accountSettingsSchema = z.object({
  foldedSections: z.array(sidebarSectionSchema),
  // The last page opened in each section, which stays under its heading while it is folded.
  lastPages: z.partialRecord(sidebarSectionSchema, pageKeySchema),
  newestFirst: z.boolean(),
});

export type AccountSettings = z.infer<typeof accountSettingsSchema>;

// An account's settings before it changes any.
export const defaultAccountSettings: AccountSettings = {
  foldedSections: [],
  lastPages: {},
  newestFirst: false,
};

// A change to some of an account's settings: each section folded or opened, each section's last
// page and the messages' order, applied to those kept, so a change from one browser never undoes
// another's.
export const accountSettingsChangeSchema = z
  .object({
    folds: z.partialRecord(sidebarSectionSchema, z.boolean()),
    lastPages: z.partialRecord(sidebarSectionSchema, pageKeySchema),
    newestFirst: z.boolean(),
  })
  .partial()
  .strict();

export type AccountSettingsChange = z.infer<typeof accountSettingsChangeSchema>;

// The sections given, each once, in the sidebar's order.
export const inSidebarOrder = (
  sections: readonly SidebarSection[],
): SidebarSection[] =>
  sidebarSections.filter((section) => sections.includes(section));

// The settings as stored, keeping only the sidebar's sections and their pages' keys, in its order,
// so a section the sidebar lost, or a value kept before a rule changed, never breaks the sidebar.
export function knownAccountSettings(stored: {
  foldedSections: readonly string[];
  lastPages: Readonly<Record<string, unknown>>;
  newestFirst: boolean;
}): AccountSettings {
  return {
    newestFirst: stored.newestFirst,
    foldedSections: inSidebarOrder(
      stored.foldedSections.flatMap((section) => {
        const known = sidebarSectionSchema.safeParse(section);
        return known.success ? [known.data] : [];
      }),
    ),
    lastPages: Object.fromEntries(
      Object.entries(stored.lastPages).filter(
        ([section, page]) =>
          sidebarSectionSchema.safeParse(section).success &&
          pageKeySchema.safeParse(page).success,
      ),
    ),
  };
}

// The settings kept with a change applied: its sections folded or opened, its last pages added and
// any order chosen.
export function withSettingsChange(
  kept: AccountSettings,
  change: AccountSettingsChange,
): AccountSettings {
  const folds = Object.entries(change.folds ?? {});
  const folded = (section: SidebarSection) =>
    folds.find(([changed]) => changed === section)?.[1] ??
    kept.foldedSections.includes(section);
  return {
    foldedSections: sidebarSections.filter(folded),
    lastPages: { ...kept.lastPages, ...change.lastPages },
    newestFirst: change.newestFirst ?? kept.newestFirst,
  };
}
