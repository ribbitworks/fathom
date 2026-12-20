// SPDX-License-Identifier: Apache-2.0

// UI tests of a note's cell in a table: a drafted note's dot sits on its words' line, and a link a
// note's Markdown can't keep is refused.

import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { nameCell } from "./test-details.ts";

test.use({ storageState: signedInAs("productManager") });

undoneAfterEach();

const feature = "Report Builder";

test("keeps a drafted note's dot on its words' line, so its row keeps its height", async ({
  page,
}) => {
  // Given a feature's empty Notes cell
  await page.goto("/features");
  await page.getByRole("textbox", { name: "Search features" }).fill(feature);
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

test("refuses a link in a note's Markdown that isn't a web address, keeping what was typed", async ({
  page,
}) => {
  // Given a feature's empty Notes cell, open in its panel's Markdown
  await page.goto("/features");
  await page.getByRole("textbox", { name: "Search features" }).fill(feature);
  const row = page.getByRole("row").filter({ has: nameCell(page, feature) });
  await row.locator('[id^="cell-"][id$="-note"]').dblclick();
  const panel = page.getByRole("region", { name: "Notes" });
  await panel.getByRole("radio", { name: "Markdown" }).click();
  const markdown = panel.getByRole("textbox", { name: "Markdown" });
  const typed = "[Help](javascript:alert(1))";
  await markdown.fill(typed);

  // When it is saved
  await panel.getByRole("button", { name: "Save" }).click();

  // Then the panel says why, keeps what was typed, and saves nothing
  await expect(panel.getByRole("alert")).toHaveText(
    "A note's links must be web addresses, starting with http or https, or Help pages, such as lists.md.",
  );
  await expect(markdown).toHaveValue(typed);
  await expect(row.locator('[id^="cell-"][id$="-note"]')).toHaveText("");
});
