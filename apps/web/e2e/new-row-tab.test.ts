// SPDX-License-Identifier: Apache-2.0

// UI tests of Tab across a table's empty row: it goes on to each cell the role can fill in, passing
// a note without opening its panel and skipping cells the role can't change.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { expectAddedRow } from "./test-new-rows.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("types a new feature across its row, past its Note, and adds it with Enter", async ({
  page,
}) => {
  // Given a new feature's Name typed in the empty row on Features
  const noted = await unpublishedKeys(page);
  await page.goto("/features");
  const table = page.getByRole("grid", { name: "Features" });
  await table.hover();
  await page.mouse.wheel(0, 10_000);
  await page.locator("#cell-new-0-name").click();
  await page.keyboard.type("Fictional Tabbed");

  // When Tab goes past Status and Description, onto Note, and on
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator("#cell-new-0-note")).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveCount(0);
  await page.keyboard.press("Tab");

  // Then the row's next cell is open for typing, and Enter adds the feature
  const customers = page.locator("#cell-new-0-customerIds");
  const editor = page.locator("#cell-new-0-customerIds-editor");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(customers).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Enter");
  await expectAddedRow(table, /^Fictional Tabbed/u);
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});
