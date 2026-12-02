// SPDX-License-Identifier: Apache-2.0

// UI tests of a calculated column on People: a Calculated date added through New column, refused
// while its Start and Add would never change, and added once its Start is Today.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { addedColumn, discardedAfterEach } from "./test-columns.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();

test("refuses a fixed date plus a fixed duration, then adds Today plus it", async ({
  page,
}) => {
  // Given the Engineering Operations Manager in New column on People, adding a Calculated date
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog
    .getByLabel("Name")
    .fill(`Fictional Launch ${String(Date.now())}`);
  await dialog.getByLabel("Type").click();
  await page
    .getByRole("option", { name: "Calculated date", exact: true })
    .click();
  const choose = async (label: string, option: string) => {
    await dialog.getByLabel(label, { exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };

  // When it's added with no Start or Add
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then each is named as needed
  await expect(dialog.getByText("Start needed")).toBeVisible();
  await expect(dialog.getByText("Add needed")).toBeVisible();

  // When its Start is a fixed date and its Add a fixed duration
  await choose("Start", "A fixed date");
  await dialog.getByLabel("Start date").fill("20270531");
  await choose("Add", "A fixed duration");
  await dialog.getByLabel("Duration", { exact: true }).fill("10 wd");
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then the dialog stays open, saying so at its foot
  await expect(dialog.getByRole("alert")).toHaveText(
    "Start or Add needs to be a column",
  );

  // And once its Start is Today, it's added
  await choose("Start", "Today");
  const field = await addedColumn(page, dialog, made);
  expect(field.type).toBe("calculated_date");
});
