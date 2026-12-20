// SPDX-License-Identifier: Apache-2.0

// UI tests, in Safari's engine too, that dragging or double-clicking a column's edge selects none of
// the headers' words.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringDirector"),
  viewport: { width: 1440, height: 900 },
});

const dragLength = 40;

const start = (page: Page) =>
  page.getByRole("columnheader", { name: /^Start/ });

const startEdge = (page: Page) => start(page).locator('[class*="columnEdge"]');

const startWidth = async (page: Page) =>
  (await start(page).boundingBox())?.width ?? 0;

const dragStartEdge = async (page: Page) => {
  const box = await startEdge(page).boundingBox();
  if (box === null) throw new Error("Start's edge isn't drawn");
  const across = box.x + box.width / 2;
  const down = box.y + box.height / 2;
  await page.mouse.move(across, down);
  await page.mouse.down();
  await page.mouse.move(across + dragLength, down, { steps: 5 });
  await page.mouse.up();
};

const selectedWords = (page: Page) =>
  page.evaluate("String(document.getSelection())");

test.beforeEach(async ({ page }) => {
  await page.goto("/people");
  await expect(startEdge(page)).toBeAttached();
});

test("dragging a column's edge selects no words", async ({ page }) => {
  // Given Start's width
  const width = await startWidth(page);

  // When its edge is dragged
  await dragStartEdge(page);

  // Then the column is wider, and no words are selected
  expect(await startWidth(page)).toBeGreaterThan(width);
  expect(await selectedWords(page)).toBe("");
});

test("double-clicking a column's edge selects no words", async ({ page }) => {
  // Given Start widened by a drag
  const width = await startWidth(page);
  await dragStartEdge(page);

  // When its edge is double-clicked
  await startEdge(page).dblclick();

  // Then the column is back to its width, and no words are selected
  expect(await startWidth(page)).toBeCloseTo(width, 0);
  expect(await selectedWords(page)).toBe("");
});
