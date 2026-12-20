// SPDX-License-Identifier: Apache-2.0

// UI tests of a cell in the empty row passed through unchanged: a list opened and left puts nothing
// in the row, though the column starts new rows on a value.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("featureLead") });

test("leaves the empty row empty when its Status list is opened and another row selected", async ({
  page,
}) => {
  // Given the empty row on Features, with its Status list open
  await page.goto("/features");
  const table = page.getByRole("grid", { name: "Features" });
  await table.hover();
  await page.mouse.wheel(0, 10_000);
  const status = page.locator('[id^="cell-new-0-status"]').first();
  await status.click();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();

  // When a cell of the feature above it is selected
  await table
    .getByRole("row")
    .filter({ hasText: /\w/u })
    .last()
    .getByRole("gridcell")
    .first()
    .click();

  // Then the empty row holds nothing and names no problem
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(table.getByText("Name needed")).toHaveCount(0);
  await expect(status).toHaveText("");
});
