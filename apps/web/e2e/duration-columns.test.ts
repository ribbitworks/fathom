// SPDX-License-Identifier: Apache-2.0

// UI tests of a Duration column on People: added with its unit, part of a unit refused with the editor
// kept open, a bare number kept in the column's unit, and every length shown in weeks.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  addedColumn,
  discardedAfterEach,
  focusedCell,
} from "./test-columns.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();

test("adds a Duration column in working days, refuses part of a unit, keeps a bare number, then shows weeks", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const name = `Fictional Notice ${String(Date.now())}`;

  // When a Duration column in working days is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Duration", exact: true }).click();
  await dialog.getByLabel("Unit").click();
  await page.getByRole("option", { name: "Working days", exact: true }).click();
  const field = await addedColumn(page, dialog, made);
  expect([field.type, field.unit]).toEqual(["duration", "wd"]);

  // And part of a unit is typed in a person's cell
  const cell = await focusedCell(page, field.id, made);
  await page.keyboard.type("1.5 mo");
  await page.keyboard.press("Enter");

  // Then it is refused under the row, its editor kept open with what was typed
  await expect(
    page.getByText(`Type a whole number for ${name}, such as 2 wk`),
  ).toBeVisible();
  const editor = page.getByRole("textbox", { name });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("1.5 mo");

  // And a bare number, typed in its place, is kept in working days
  await editor.fill("10");
  await page.keyboard.press("Enter");
  await expect(cell).toHaveText(/^10 wd\b/u);

  // And once Show in chooses weeks, the length shows in weeks
  await page.getByRole("button", { name: `${name} column` }).click();
  await page.getByRole("menuitem", { name: "Weeks" }).click();
  await expect(cell).toHaveText(/^2 wk\b/u);

  // And in the person's details its amount is beside its own unit, and takes another chosen there
  await cell
    .locator("xpath=ancestor::tr")
    .getByRole("button", { name: /^Show details of / })
    .click();
  await page.getByRole("button", { name: `Change ${name}` }).click();
  const amount = page.getByRole("textbox", { name, exact: true });
  await expect(amount).toHaveValue("10");
  await page
    .getByRole("combobox", { name: `${name} unit` })
    .selectOption("Months");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().includes("/api/people/"),
  );
  await amount.press("Enter");
  await expect(cell).toHaveText(/^43\.5 wk\b/u);
  expect((await saved).ok()).toBe(true);
});

test("refuses a Duration column with no unit, sending nothing it can't keep", async ({
  page,
}) => {
  await page.goto("/people");
  const refused = await send(page, "POST", "/api/people/columns", {
    name: `Fictional Notice ${String(Date.now())}`,
    type: "duration",
    visibility: "general",
  });
  expect(refused.ok).toBe(false);
});
