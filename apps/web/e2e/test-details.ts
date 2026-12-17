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

// Two clicks in one place, wherever the page has moved since, the second at once or after what is
// given, such as the details the first opens.
export async function clickTwice(
  page: Page,
  cell: Locator,
  between?: () => Promise<void>,
) {
  await cell.scrollIntoViewIfNeeded();
  const box = await cell.boundingBox();
  if (box === null) throw new Error("The cell isn't drawn");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const press = (clickCount: number) =>
    Promise.all([
      page.mouse.down({ clickCount }),
      page.mouse.up({ clickCount }),
    ]);
  if (between === undefined) {
    await Promise.all([press(1), press(2)]);
    return;
  }
  await press(1);
  await between();
  await press(2);
}
