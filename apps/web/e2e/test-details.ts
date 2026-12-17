// SPDX-License-Identifier: Apache-2.0

// How the UI tests click a table's cells: once on a record's name to open its details, once the wait
// for a second click is over, and twice in one place.

import type { Locator, Page } from "@playwright/test";

const names = "[data-names-details]";

// The cell of a record's name, in a table whose records have details.
export const nameCell = (page: Page, name: string): Locator =>
  page
    .locator(names)
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();

export const openDetailsOf = (page: Page, name: string): Promise<void> =>
  nameCell(page, name).click();

export const openRowDetails = (row: Locator): Promise<void> =>
  row.locator(names).first().click();

// Two clicks in one place, the second a while after the first, wherever the page has moved since.
export async function clickTwice(page: Page, cell: Locator, apart: number) {
  await cell.scrollIntoViewIfNeeded();
  const box = await cell.boundingBox();
  if (box === null) throw new Error("The cell isn't drawn");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const clickCount of [1, 2]) {
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
    // A person's own pause, which nothing on the page marks.
    if (clickCount === 1) await page.waitForTimeout(apart);
  }
}
