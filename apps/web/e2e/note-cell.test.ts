// SPDX-License-Identifier: Apache-2.0

// UI tests of a note's cell in a table: a drafted note's dot sits on its words' line.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { nameCell } from "./test-details.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

const feature = "Report Builder";

let noted: ReadonlySet<string> = new Set();

test.beforeEach(async ({ page }) => {
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

test("keeps a drafted note's dot on its words' line, so its row keeps its height", async ({
  page,
}) => {
  // Given a feature's empty Notes cell
  await page.goto("/features");
  await page
    .getByRole("textbox", { name: "Search features" })
    .fill(feature);
  const name = nameCell(page, feature);
  const row = page.getByRole("row").filter({ has: name });
  const cell = row.locator('[id^="cell-"][id$="-note"]');
  const height = (await name.boundingBox())?.height;

  // When a note is written in it and saved, as a draft
  await cell.dblclick();
  const panel = page.getByRole("region", { name: "Notes" });
  await panel.getByRole("textbox", { name: "Note" }).fill("Fictional words");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(cell).toContainText("Fictional words");

  // Then the cell, its dot before its words, is no taller than its row's name
  expect((await cell.boundingBox())?.height).toBe(height);
});
