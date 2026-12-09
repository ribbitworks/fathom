// SPDX-License-Identifier: Apache-2.0

// Tests of an account's own settings as sent and changed.

import { describe, expect, it } from "vitest";
import {
  accountSettingsChangeSchema,
  withSettingsChange,
  inSidebarOrder,
  knownAccountSettings,
  type SidebarSection,
} from "./account-settings.ts";

describe("a change to an account's settings", () => {
  it.each([
    ["sections folded and opened", { folds: { mine: true, help: false } }],
    ["the last pages", { lastPages: { plan: "/features", mine: "page-1" } }],
    ["the messages' order", { newestFirst: true }],
    ["no fold", { folds: {} }],
    ["nothing", {}],
  ])("takes %s", (_, change) => {
    expect(accountSettingsChangeSchema.safeParse(change).success).toBe(true);
  });

  it.each([
    ["a section the sidebar doesn't have", { folds: { reports: true } }],
    ["a fold that isn't yes or no", { folds: { mine: "yes" } }],
    ["every fold as a list", { foldedSections: ["mine"] }],
    ["a setting there isn't", { theme: "dark" }],
    ["a last page in no section", { lastPages: { reports: "/reports" } }],
    ["an empty last page", { lastPages: { plan: "" } }],
    ["a last page too long", { lastPages: { plan: "x".repeat(201) } }],
    ["an order that isn't yes or no", { newestFirst: "newest" }],
  ])("refuses %s", (_, change) => {
    expect(accountSettingsChangeSchema.safeParse(change).success).toBe(false);
  });
});

describe("a change applied to the settings kept", () => {
  const kept = {
    foldedSections: ["plan", "history"] as SidebarSection[],
    lastPages: { plan: "/projects", help: "/help" },
    newestFirst: false,
  };

  it("folds and opens only the sections it names, keeping the rest, in the sidebar's order", () => {
    expect(
      withSettingsChange(kept, {
        folds: { help: true, plan: false, mine: false },
      }).foldedSections,
    ).toEqual(["history", "help"]);
  });

  it("adds its last pages to those kept", () => {
    expect(
      withSettingsChange(kept, { lastPages: { plan: "/features" } }).lastPages,
    ).toEqual({ plan: "/features", help: "/help" });
  });

  it("chooses the messages' order, keeping the folds and pages", () => {
    expect(withSettingsChange(kept, { newestFirst: true })).toEqual({
      ...kept,
      newestFirst: true,
    });
  });

  it("keeps everything for a change of nothing", () => {
    expect(withSettingsChange(kept, {})).toEqual(kept);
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
        newestFirst: true,
      }),
    ).toEqual({
      foldedSections: ["plan", "help"],
      lastPages: { plan: "/features", mine: "page-1" },
      newestFirst: true,
    });
  });

  it.each([
    ["a section the sidebar lost", { reports: "/reports" }],
    ["a page's key that isn't text", { plan: 7 }],
    ["an empty page's key", { plan: "" }],
    ["a page's key too long", { plan: "x".repeat(201) }],
  ])("leaves out %s", (_, lastPages) => {
    expect(
      knownAccountSettings({
        foldedSections: ["fictional"],
        lastPages,
        newestFirst: false,
      }),
    ).toEqual({ foldedSections: [], lastPages: {}, newestFirst: false });
  });
});
