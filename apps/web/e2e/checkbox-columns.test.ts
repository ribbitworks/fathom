// SPDX-License-Identifier: Apache-2.0

// UI tests of a checkbox column on People: added through New column, which asks nothing about being
// filled in, then a person's box ticked with a click and unticked with Space.

import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

undoneAfterEach();

test("adds a checkbox column, then ticks and unticks a person's box", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People, with one person found
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const name = `Fictional First Aider ${String(Date.now())}`;

  // When a checkbox column is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Checkbox" }).click();

  // Then the dialog asks nothing about the column being filled in
  await expect(dialog.getByLabel("Required", { exact: true })).toHaveCount(0);
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as { field: { id: string } };
  await expect(dialog).toHaveCount(0);

  // And a person's box in it is ticked with a click and unticked with Space
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const cell = page.locator(`[id^="cell-"][id$="-${field.id}"]`).first();
  await expect(cell).toHaveText("No");
  await cell.click();
  await expect(cell).toContainText("Yes");
  await page.keyboard.press("Space");
  await expect(cell).toContainText("No");
});
