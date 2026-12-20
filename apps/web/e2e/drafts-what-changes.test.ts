// SPDX-License-Identifier: Apache-2.0

// UI tests of the Drafts table's What changes cut short by a narrow column: no value's ground past
// the cut, and the whole change in the cell's tip.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const change = "Name from Search to Search and discovery";

const whatChanges = (page: Page) =>
  page.getByRole("columnheader", { name: /^What changes/ });

const edgeOf = (page: Page) =>
  whatChanges(page).locator('[class*="columnEdge"]');

test.beforeEach(async ({ page }) => {
  await page.goto("/drafts");
  const header = await whatChanges(page).boundingBox();
  const edge = await edgeOf(page).boundingBox();
  if (header === null || edge === null) throw new Error("No What changes");
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(header.x + 150, edge.y + edge.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
});

const cellOf = (page: Page) =>
  page.locator('[id^="cell-"][id$="-changes"]').filter({ hasText: change });

test("draws no ground for a value the cut reaches, so none runs past the ellipsis", async ({
  page,
}) => {
  // Given a change cut short inside its first value
  const cell = cellOf(page);
  const box = await cell.boundingBox();
  const value = await cell.getByText("Search", { exact: true }).boundingBox();
  if (box === null || value === null) throw new Error("No cell");
  const id = await cell.getAttribute("id");
  const padding = await page.evaluate<number>(
    `parseFloat(getComputedStyle(document.getElementById(${JSON.stringify(id)})).paddingRight)`,
  );
  const contentEnd = box.x + box.width - padding;
  expect([
    value.x + 3 < contentEnd,
    value.x + value.width > contentEnd - 16,
  ]).toEqual([true, true]);

  // Then no ground is drawn under the value's words: the cell shows there as in its padding
  const strip = (x: number) =>
    page.screenshot({
      clip: { x, y: value.y + value.height - 2, width: 2, height: 1 },
    });
  await page.mouse.move(0, 0);
  expect((await strip(value.x + 1)).equals(await strip(box.x + 1))).toBe(true);
});

test("gives the whole change in the cell's tip", async ({ page }) => {
  // When the pointer rests on the cut change
  await cellOf(page).hover();

  // Then its tip gives the whole of it
  await expect(page.getByRole("tooltip")).toHaveText(change);
});
