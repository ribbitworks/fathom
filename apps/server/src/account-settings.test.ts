// SPDX-License-Identifier: Apache-2.0

// Tests for the settings each account keeps for itself, against a PostgreSQL server of its own.
// Which changes are taken is in packages/shared's account-settings.test.ts.

import { accountSettings, changeSets } from "@fathom/db";
import {
  type AccountSettings,
  defaultAccountSettings,
  roleSchema,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const path = "/api/account-settings";

const settingsOf = async (cookie: string) =>
  (await test.request(cookie, "GET", path)).json<AccountSettings>();

const changed = (cookie: string, body: object) =>
  test.request(cookie, "PATCH", path, body);

describe("an account's own settings", () => {
  it.each(roleSchema.options.map((role) => [role]))(
    "are kept for the %s's account alone, and read back",
    async (role) => {
      // Given two accounts with the role
      const { cookie } = await test.signedIn(role);
      const other = await test.signedIn(role);
      expect(await settingsOf(cookie)).toEqual(defaultAccountSettings);

      // When one folds two sections
      const response = await changed(cookie, {
        folds: { help: true, mine: true },
      });

      // Then they are kept for it, in the sidebar's order, and not for the other
      const kept = {
        ...defaultAccountSettings,
        foldedSections: ["mine", "help"],
      };
      expect([response.statusCode, response.json()]).toEqual([200, kept]);
      expect(await settingsOf(cookie)).toEqual(kept);
      expect(await settingsOf(other.cookie)).toEqual(defaultAccountSettings);
    },
  );

  it("leaves out a kept section the sidebar no longer has", async () => {
    // Given a section kept before the sidebar lost it, folded and with a last page
    const { cookie, id } = await test.signedIn("administrator");
    await test.connection.insert(accountSettings).values({
      userId: id,
      foldedSections: ["help", "fictional", "plan"],
      lastPages: { fictional: "/reports", plan: "/features" },
    });

    // When the settings are read, then only the sidebar's sections come back, in its order
    expect(await settingsOf(cookie)).toEqual({
      foldedSections: ["plan", "help"],
      lastPages: { plan: "/features" },
      newestFirst: false,
    });
  });

  it("folds and opens the sections sent and adds the last pages sent, keeping the rest", async () => {
    const { cookie } = await test.signedIn("administrator");
    await changed(cookie, { folds: { plan: true, people: true } });
    await changed(cookie, { lastPages: { plan: "/projects", help: "/help" } });

    await changed(cookie, { folds: { history: true, plan: false } });
    await changed(cookie, { lastPages: { plan: "/features" } });
    const response = await changed(cookie, {});

    expect(response.json()).toEqual({
      foldedSections: ["people", "history"],
      lastPages: { plan: "/features", help: "/help" },
      newestFirst: false,
    });
  });

  it("keeps the folds each browser makes, whatever the other last read", async () => {
    // Given two browsers signed in as one account, both having read no folds
    const { cookie } = await test.signedIn("administrator");

    // When each folds a section at the same moment
    await Promise.all([
      changed(cookie, { folds: { help: true } }),
      changed(cookie, { folds: { administration: true } }),
    ]);

    // Then both stay folded
    expect((await settingsOf(cookie)).foldedSections).toEqual([
      "administration",
      "help",
    ]);
  });

  it("keeps a last page sent before any fold", async () => {
    const { cookie } = await test.signedIn("administrator");

    await changed(cookie, { lastPages: { plan: "/projects" } });

    expect(await settingsOf(cookie)).toEqual({
      foldedSections: [],
      lastPages: { plan: "/projects" },
      newestFirst: false,
    });
  });

  it("keeps the messages' order chosen, with the folds kept, for the account alone", async () => {
    // Given an account with a folded section, and another account
    const { cookie } = await test.signedIn("executive");
    const other = await test.signedIn("executive");
    await changed(cookie, { folds: { help: true } });

    // When it chooses newest first
    const response = await changed(cookie, { newestFirst: true });

    // Then the order is kept with its fold and read back, and the other account keeps oldest first
    const kept = {
      ...defaultAccountSettings,
      foldedSections: ["help"],
      newestFirst: true,
    };
    expect([response.statusCode, response.json()]).toEqual([200, kept]);
    expect(await settingsOf(cookie)).toEqual(kept);
    expect((await settingsOf(other.cookie)).newestFirst).toBe(false);
  });

  it("refuses a section the sidebar doesn't have", async () => {
    const { cookie } = await test.signedIn("administrator");

    const response = await changed(cookie, { folds: { reports: true } });

    expect(response.statusCode).toBe(400);
    expect(await settingsOf(cookie)).toEqual(defaultAccountSettings);
  });

  it("leaves the change history alone", async () => {
    const { cookie } = await test.signedIn("administrator");
    const before = await test.connection.$count(changeSets);

    await changed(cookie, { folds: { help: true } });

    expect(await test.connection.$count(changeSets)).toBe(before);
  });

  it.each([
    ["read", "GET"],
    ["changed", "PATCH"],
  ] as const)("can't be %s signed out", async (_, method) => {
    const response = await test.request("", method, path, { folds: {} });

    expect(response.statusCode).toBe(401);
  });
});
