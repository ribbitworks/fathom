// SPDX-License-Identifier: Apache-2.0

// UI tests of a text column on People: added through New column, then a person's long text typed
// in its cell, shown cut short on one line there and whole in their details.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  addedColumn,
  discardedAfterEach,
  focusedCell,
} from "./test-columns.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();

// Long enough to be cut short in its cell, and within a text column's 200 characters.
const directions =
  "Take the east stairs to the second floor, then follow the corridor past the kitchen to the last door on the left, beside the window.";

test("adds a text column, then shows a person's long text cut short in its cell and whole in their details", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const name = `Fictional Directions ${String(Date.now())}`;

  // When a text column is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Text", exact: true }).click();
  const field = await addedColumn(page, dialog, made);

  // And a person's long text is typed in its cell
  const cell = await focusedCell(page, field.id, made);
  await page.keyboard.type(directions);
  await page.keyboard.press("Enter");

  // Then the cell shows it on one line, its row as tall as the Live row under it, and the person's
  // details show it whole
  await expect(cell).toContainText(directions);
  const row = await cell.locator("xpath=ancestor::tr").boundingBox();
  const live = await cell
    .locator("xpath=ancestor::tr/following-sibling::tr[1]")
    .boundingBox();
  expect(row).not.toBeNull();
  expect(live).not.toBeNull();
  expect(row?.height).toBe(live?.height);
  // Its draft's words for screen readers sit within the cell, not elsewhere in the table: none lies
  // more than a pixel, Mantine's margin of -1px, outside the cell's box.
  const cellId = String(await cell.getAttribute("id"));
  await expect(cell).toContainText("Draft");
  expect(
    await page.evaluate(`(() => {
      const box = document.getElementById(${JSON.stringify(cellId)});
      const outer = box.getBoundingClientRect();
      return [...box.querySelectorAll(".mantine-VisuallyHidden-root")]
        .map((each) => each.getBoundingClientRect())
        .filter((inner) =>
          inner.left < outer.left - 1 || inner.right > outer.right + 1 ||
          inner.top < outer.top - 1 || inner.bottom > outer.bottom + 1)
        .map((inner) => [inner.left, inner.top, outer.left, outer.top].map(Math.round));
    })()`),
  ).toEqual([]);
  // Cut short, its text sets no width: the table scrolls no further than its columns reach.
  expect(
    await page.evaluate(`(() => {
      const grid = document.querySelector('[role=grid]');
      let frame = grid.parentElement;
      while (getComputedStyle(frame).overflowX === 'visible') frame = frame.parentElement;
      return frame.scrollWidth - Math.ceil(grid.getBoundingClientRect().width);
    })()`),
  ).toBeLessThanOrEqual(0);
  await cell.hover();
  await page
    .getByRole("button", { name: "Show details of Samuel Richter" })
    .click();
  const details = page.getByRole("region", { name: "Samuel Richter" });
  await expect(details.getByText(directions, { exact: true })).toBeVisible();
  // And the page itself never scrolls, however long the details
  expect(
    await page.evaluate(
      "document.scrollingElement.scrollHeight - window.innerHeight",
    ),
  ).toBeLessThanOrEqual(0);
});
