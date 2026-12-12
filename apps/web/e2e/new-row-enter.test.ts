// SPDX-License-Identifier: Apache-2.0

// UI tests of Enter in a table's empty row: it opens a cell, whatever the row holds, and adds the row
// from the cell's editor.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { expectAddedRow } from "./test-new-rows.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens a cell of a half-filled new row with Enter, and adds the row with Enter in it", async ({
  page,
}) => {
  // Given a new customer's Name typed in the empty row, with its Description selected
  const noted = await unpublishedKeys(page);
  await page.goto("/projects?tab=customers");
  const table = page.getByRole("grid", { name: "Customers" });
  const newRow = table.getByRole("row", { name: "New customer" });
  await newRow.getByRole("gridcell").first().click();
  await page.keyboard.type("Fictional Jetty");
  await page.keyboard.press("Tab");
  const description = table.getByRole("textbox", { name: "Description" });
  await expect(description).toBeFocused();
  await page.keyboard.press("Escape");
  // The cell takes focus a moment after its editor goes, and Enter before then goes nowhere.
  await expect(page.locator("#cell-new-0-description")).toBeFocused();

  // When Enter is pressed, then a description typed
  await page.keyboard.press("Enter");
  await expect(description).toBeFocused();
  await page.keyboard.type("Fictional ferries");
  await expect(description).toHaveValue("Fictional ferries");

  // Then Enter in the editor adds the customer with both
  await page.keyboard.press("Enter");
  await expectAddedRow(table, /^Fictional Jetty.*Fictional ferries/u);
  await expect
    .poll(async () => (await unpublishedKeys(page)).size)
    .toBe(noted.size + 1);
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});
