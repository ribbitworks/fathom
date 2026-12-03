// SPDX-License-Identifier: Apache-2.0

// UI tests of a calculated column on People working out from a person's own Start, which moves its
// Class up to the Start date's.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { addedColumn, discardedAfterEach } from "./test-columns.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const made = discardedAfterEach();

test("adds a person's Start plus a fixed duration, in the Start date's class", async ({
  page,
}) => {
  // Given the Engineering Director in New column on People, adding a Calculated date
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog
    .getByLabel("Name")
    .fill(`Fictional Probation ${String(Date.now())}`);
  await dialog.getByLabel("Type").click();
  await page
    .getByRole("option", { name: "Calculated date", exact: true })
    .click();

  // When its Start is the person's own Start, plus 3 months
  await dialog.getByLabel("Start", { exact: true }).click();
  await page.getByRole("option", { name: "Start", exact: true }).click();
  await dialog.getByLabel("Add", { exact: true }).click();
  await page
    .getByRole("option", { name: "A fixed duration", exact: true })
    .click();
  await dialog.getByLabel("Duration", { exact: true }).fill("3");
  const unit = dialog.getByRole("combobox", { name: "Duration unit" });
  await unit.selectOption("Months");

  // And Enter on the menu of units doesn't add the column
  await unit.press("Enter");
  await expect(dialog).toBeVisible();

  // Then Class moves up to Personal, the Start date's class, and the column is added from it
  await expect(dialog.getByRole("radio", { name: /^Personal/u })).toBeChecked();
  const field = await addedColumn(page, dialog, made);
  expect(field).toMatchObject({
    visibility: "personal",
    calculation: {
      start: { column: "startDate" },
      add: { length: { amount: 3, unit: "mo" } },
    },
  });
});
