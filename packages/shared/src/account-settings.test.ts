// SPDX-License-Identifier: Apache-2.0

// Tests of an account's own settings as sent and changed.

import { describe, expect, it } from "vitest";
import {
  accountSettingsChangeSchema,
  inSidebarOrder,
  knownAccountSettings,
} from "./account-settings.ts";

describe("a change to an account's settings", () => {
  it.each([
    ["the folded sections", { foldedSections: ["mine", "help"] }],
    ["no section folded", { foldedSections: [] }],
    ["the last pages", { lastPages: { plan: "Features", mine: "page-1" } }],
    ["no last page", { lastPages: {} }],
    ["nothing", {}],
  ])("takes %s", (_, change) => {
    expect(accountSettingsChangeSchema.safeParse(change).success).toBe(true);
  });

  it.each([
    ["a section the sidebar doesn't have", { foldedSections: ["reports"] }],
    ["a setting there isn't", { theme: "dark" }],
    ["sections not in a list", { foldedSections: "mine" }],
    ["a last page in no section", { lastPages: { reports: "Features" } }],
    ["an empty last page", { lastPages: { plan: "" } }],
    ["a last page too long", { lastPages: { plan: "x".repeat(201) } }],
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

describe("settings as stored", () => {
  it("keeps the sidebar's sections, in its order, and their pages' keys", () => {
    expect(
      knownAccountSettings({
        foldedSections: ["help", "plan"],
        lastPages: { plan: "/features", mine: "page-1" },
      }),
    ).toEqual({
      foldedSections: ["plan", "help"],
      lastPages: { plan: "/features", mine: "page-1" },
    });
  });

  it.each([
    ["a section the sidebar lost", { reports: "/reports" }],
    ["a page's key that isn't text", { plan: 7 }],
    ["an empty page's key", { plan: "" }],
    ["a page's key too long", { plan: "x".repeat(201) }],
  ])("leaves out %s", (_, lastPages) => {
    expect(
      knownAccountSettings({ foldedSections: ["fictional"], lastPages }),
    ).toEqual({ foldedSections: [], lastPages: {} });
  });
});
