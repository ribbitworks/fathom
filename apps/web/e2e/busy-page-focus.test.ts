// SPDX-License-Identifier: Apache-2.0

// UI tests of a details panel on a busy page: focus that comes late, to its heading or to a value
// just left, doesn't close a picker opened meanwhile.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { nameCell } from "./test-details.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// How long the page is kept from its timers due at once, longer than opening a picker takes.
const busyFor = 1500;

// Opens a person's details, on a page whose timers due at once can be kept waiting.
async function openDetails(page: Page, busy: boolean) {
  await page.addInitScript(`(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = (act, wait, ...given) =>
      later(act, window.busy === true && !(wait > 0) ? ${String(busyFor)} : wait, ...given);
  })()`);
  await page.goto("/people");
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const name = nameCell(page, "Samuel Richter");
  await expect(name).toBeAttached();
  if (busy) await page.evaluate("window.busy = true");
  // The shortcut, since a click leaves focus on the name.
  await name.press("ControlOrMeta+Enter");
}

// Lets a busy page catch up with what it was kept from.
const caughtUp = (page: Page) =>
  page.evaluate(
    `window.busy = false; new Promise((done) => { setTimeout(done, ${String(busyFor)}); })`,
  );

test("keeps a picker open in a person's details opened on a busy page", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on a busy People page, a person's details just opened
  await openDetails(page, true);

  // When Reports to is changed at once
  await page.getByRole("button", { name: "Change Reports to" }).click();
  const manager = page.getByRole("option", { name: /^Max Munk/ });
  await expect(manager).toBeVisible();

  // Then its picker is still open once the page has caught up
  await caughtUp(page);
  await expect(manager).toBeVisible();
});

test("keeps a picker open when another value was left to open it on a busy page", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on a person's details, Reports to being changed
  await openDetails(page, false);
  await page.getByRole("button", { name: "Change Reports to" }).click();
  await expect(page.getByRole("option", { name: /^Max Munk/ })).toBeVisible();

  // When the page is busy as Position is changed instead
  await page.evaluate("window.busy = true");
  await page.getByRole("button", { name: "Change Position" }).click();
  const position = page.getByRole("option", { name: /^Test Engineer/ });
  await expect(position).toBeVisible();

  // Then its picker is still open once the page has caught up
  await caughtUp(page);
  await expect(position).toBeVisible();
});
