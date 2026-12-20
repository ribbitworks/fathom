// SPDX-License-Identifier: Apache-2.0

// UI tests of a row's menu opened from the keyboard: on a table wider than the window, where it opens,
// near the window's foot, whether the table moves and where focus goes once it closes; and opened again
// as the last one fades.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

const width = 1440;

for (const { page: shown, address } of [
  { page: "Features", address: "/features" },
  { page: "Customers", address: "/projects?tab=customers" },
]) {
  test(`opens a row's menu from Shift+F10 under the cell on ${shown}, inside the window`, async ({
    page,
  }) => {
    // Given the table in a window narrower than it, not scrolled sideways, with a cell selected
    await page.setViewportSize({ width, height: 800 });
    await page.goto(address);
    const grid = page.getByRole("grid", { name: shown, exact: true });
    await expect(grid).toBeVisible();
    const cell = grid.getByRole("row").nth(1).getByRole("gridcell").nth(1);
    await cell.click();
    await expect(cell).toBeFocused();
    const cellBox = await cell.boundingBox();
    if (cellBox === null) throw new Error("The cell isn't drawn");

    // When Shift+F10 is pressed there
    await page.keyboard.press("Shift+F10");

    // Then the menu opens under the cell, whole and inside the window
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    // Focus moves into the menu a frame after it shows.
    await expect(cell).not.toBeFocused();
    const box = await menu.boundingBox();
    if (box === null) throw new Error("The menu isn't drawn");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(Math.abs(box.x - cellBox.x)).toBeLessThan(cellBox.width);

    // And moving through it leaves the table where it was
    await page.keyboard.press("ArrowDown");
    expect((await cell.boundingBox())?.x).toBe(cellBox.x);

    // And closing it puts focus back on the cell
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(cell).toBeFocused();
  });
}

test("opens a row's menu from Shift+F10 in the last record's row near the window's foot, clear of the cell", async ({
  page,
}) => {
  // Given a short window, with a cell in the last record's row selected
  await page.setViewportSize({ width, height: 520 });
  await page.goto("/projects?tab=customers");
  const grid = page.getByRole("grid", { name: "Customers", exact: true });
  const cell = grid
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: /^Actions for / }) })
    .last()
    .getByRole("gridcell")
    .nth(1);
  await cell.click();
  await expect(cell).toBeFocused();

  // When Shift+F10 is pressed there
  await page.keyboard.press("Shift+F10");

  // Then the menu opens whole inside the window, above or below the cell, never over it
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(cell).not.toBeFocused();
  const box = await menu.boundingBox();
  const cellBox = await cell.boundingBox();
  if (box === null || cellBox === null) throw new Error("Not drawn");
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(520);
  const clear =
    box.y + box.height <= cellBox.y + 1 ||
    box.y >= cellBox.y + cellBox.height - 1;
  expect(clear).toBe(true);
});

test("opens a row's menu from Shift+F10 while the last one is still closing", async ({
  page,
}) => {
  // Given a row's menu, opened with a right-click on a cell, with the page's clock stopped
  await page.clock.install();
  await page.goto("/features");
  const grid = page.getByRole("grid", { name: "Features", exact: true });
  const cell = grid.getByRole("row").nth(1).getByRole("gridcell").nth(1);
  await cell.click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);

  // When it closes and, before it has faded, Shift+F10 is pressed on the cell
  await page.keyboard.press("Escape");
  // Focus goes back to the cell only once the clock runs, so a click puts it there.
  await cell.click();
  await page.keyboard.press("Shift+F10");
  await page.clock.runFor(1000);

  // Then the menu opens and stays open
  await expect(menu).toBeVisible();
  await expect(cell).not.toBeFocused();
});
