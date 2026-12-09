// SPDX-License-Identifier: Apache-2.0

// UI tests of a Record column on People: added through New column, linking to People, Features or
// Projects, then a record linked from the keyboard in a cell, by typing part of its name.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  addedColumn,
  discardedAfterEach,
  focusedCell,
} from "./test-columns.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();

const cases = [
  {
    table: "People",
    linkedTable: "people",
    typed: "Lorenza",
    linked: "Lorenza Thiel",
  },
  {
    table: "Features",
    linkedTable: "features",
    typed: "Barcode",
    linked: "Barcode Scanning",
  },
  {
    table: "Projects",
    linkedTable: "projects",
    typed: "Crane",
    linked: "P-2001 Crane Control",
  },
];

for (const { table, linkedTable, typed, linked } of cases) {
  test(`adds a column linking to ${table}, then links a record typed in a cell`, async ({
    page,
  }) => {
    // Given the Engineering Operations Manager on People
    await page.goto("/people");
    await expect(page.getByRole("grid", { name: "People" })).toBeVisible();

    // When a column linking to the table is added through New column
    await page.getByRole("button", { name: "New column" }).click();
    const dialog = page.getByRole("dialog", { name: "New column" });
    await dialog
      .getByLabel("Name")
      .fill(`Fictional Link ${String(Date.now())}`);
    await dialog.getByLabel("Type").click();
    await page.getByRole("option", { name: "Record", exact: true }).click();
    await expect(dialog.getByLabel("Table")).toHaveValue("People");
    await dialog.getByLabel("Table").click();
    await page.getByRole("option", { name: table, exact: true }).click();
    await expect(dialog.getByLabel("Table")).toHaveValue(table);
    const field = await addedColumn(page, dialog, made);
    expect(field).toMatchObject({ type: "record", linkedTable });

    // And a record is linked from the keyboard in a person's cell
    const cell = await focusedCell(page, field.id, made);
    await page.keyboard.press("Enter");
    await page.keyboard.type(typed);
    await expect(page.getByRole("option", { name: linked })).toBeVisible();
    await page.keyboard.press("Enter");

    // Then the cell names the record linked
    await expect(cell).toContainText(linked);
  });
}
