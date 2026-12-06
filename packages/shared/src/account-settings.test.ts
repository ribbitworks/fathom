// SPDX-License-Identifier: Apache-2.0

// Tests of an account's own settings as sent and changed.

import { describe, expect, it } from "vitest";
import {
  accountSettingsChangeSchema,
  inSidebarOrder,
} from "./account-settings.ts";

describe("a change to an account's settings", () => {
  it.each([
    ["the folded sections", { foldedSections: ["mine", "help"] }],
    ["no section folded", { foldedSections: [] }],
    ["nothing", {}],
  ])("takes %s", (_, change) => {
    expect(accountSettingsChangeSchema.safeParse(change).success).toBe(true);
  });

  it.each([
    ["a section the sidebar doesn't have", { foldedSections: ["reports"] }],
    ["a setting there isn't", { theme: "dark" }],
    ["sections not in a list", { foldedSections: "mine" }],
  ])("refuses %s", (_, change) => {
    expect(accountSettingsChangeSchema.safeParse(change).success).toBe(false);
  });
});

describe("sections in the sidebar's order", () => {
  it("puts each once, in the sidebar's order", () => {
    expect(inSidebarOrder(["help", "plan", "help", "mine"])).toEqual([
      "plan",
      "mine",
      "help",
    ]);
  });
});
