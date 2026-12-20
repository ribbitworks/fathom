// SPDX-License-Identifier: Apache-2.0

// UI tests of a new row's menu on a table without drafts, a private page: the row waits while its
// menu is open, so Clear row takes it away unadded, and is added once focus goes elsewhere.

import type { Page } from "@playwright/test";

import { signedInAs } from "./test-accounts.ts";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { openNewPage } from "./test-private-pages.ts";

test.use({ storageState: signedInAs("featureLead") });

const { undoAfter } = undoneAfterEach();
const pageName = () => `Fictional follow-ups ${Date.now().toString(36)}`;

// A new page with a row typed into its empty row, counting the rows sent to be added.
async function typedRow(page: Page) {
  const { columnIds } = await openNewPage(page, undoAfter, pageName(), [
    { name: "Name", type: "text" },
    { name: "Detail", type: "text" },
  ]);
  const sent = { rows: 0 };
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/rows")) {
      sent.rows += 1;
    }
  });
  await page.locator(`#cell-new-0-${String(columnIds[0])}`).click();
  await page.keyboard.type("Fictional waiting");
  await page.keyboard.press("Tab");
  return sent;
}

test("keeps a new row unadded while its menu is open, and Clear row takes it away", async ({
  page,
}) => {
  // Given a row typed into a private page's empty row
  const sent = await typedRow(page);

  // When its ⋯ menu opens
  await page.getByRole("button", { name: "Actions for new row" }).click();

  // Then the menu offers Clear row, nothing has been sent, and Clear row takes the row away
  const clear = page.getByRole("menuitem", { name: "Clear row" });
  await expect(clear).toBeVisible();
  expect(sent.rows).toBe(0);
  await clear.click();
  await expect(page.getByText("Fictional waiting")).toHaveCount(0);
  expect(sent.rows).toBe(0);
});

test("adds a new row once focus goes elsewhere from its Shift+F10 menu", async ({
  page,
}) => {
  // Given a row typed into a private page's empty row, with its menu opened from the keys
  const sent = await typedRow(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menuitem", { name: "Clear row" })).toBeVisible();

  // When the page's search is selected
  await page.getByRole("textbox", { name: /^Search/u }).click();

  // Then the row is sent to be added
  await expect.poll(() => sent.rows).toBe(1);
});
