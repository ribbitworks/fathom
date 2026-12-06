// SPDX-License-Identifier: Apache-2.0

// The settings an account keeps for itself on the server, such as the sidebar's folded sections,
// as they are sent and changed.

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

export const accountSettingsSchema = z.object({
  foldedSections: z.array(sidebarSectionSchema),
});

export type AccountSettings = z.infer<typeof accountSettingsSchema>;

// An account's settings before it changes any.
export const defaultAccountSettings: AccountSettings = { foldedSections: [] };

// A change to some of an account's settings, the rest kept as they are.
export const accountSettingsChangeSchema = accountSettingsSchema
  .partial()
  .strict();

export type AccountSettingsChange = z.infer<typeof accountSettingsChangeSchema>;

// The sections given, each once, in the sidebar's order.
export const inSidebarOrder = (
  sections: readonly SidebarSection[],
): SidebarSection[] =>
  sidebarSections.filter((section) => sections.includes(section));
