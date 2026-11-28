// SPDX-License-Identifier: Apache-2.0

// UI test of a Link to another table column on People: added through New column, then a person
// linked from the keyboard in a cell, by typing part of a name.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// What a run drafted, discarded so no run leaves a column behind: the person's draft first, since
// it depends on the column's.
const made: { personId?: string; fieldId?: string } = {};

test.afterEach(async ({ page }) => {
  const { personId, fieldId } = made;
  delete made.personId;
  delete made.fieldId;
  for (const path of [
    ...(personId === undefined ? [] : [`/api/people/${personId}/draft`]),
    ...(fieldId === undefined ? [] : [`/api/people/columns/${fieldId}/draft`]),
  ]) {
    const answer = await send(page, "DELETE", path);
    expect
      .soft(answer.ok, `${path}: ${JSON.stringify(answer.body)}`)
      .toBe(true);
  }
});

test("adds a link column, then links a person typed in a cell", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const name = `Fictional Mentor ${String(Date.now())}`;

  // When a column linking to People is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Type").click();
  await page
    .getByRole("option", { name: "Link to another table", exact: true })
    .click();
  await expect(dialog.getByLabel("Table")).toHaveValue("People");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as {
    field: { id: string; type: string; linkedTable: string };
  };
  made.fieldId = field.id;
  expect(field).toMatchObject({ type: "record", linkedTable: "people" });
  await expect(dialog).toHaveCount(0);

  // And a person is linked from the keyboard in a person's cell
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const cell = page
    .getByRole("row", { name: /^Samuel Richter / })
    .locator(`[id^="cell-"][id$="-${field.id}"]`);
  made.personId = String(await cell.getAttribute("id"))
    .replace(/^cell-/u, "")
    .replace(`-${field.id}`, "");
  await cell.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Lorenza");
  await expect(
    page.getByRole("option", { name: "Lorenza Thiel" }),
  ).toBeVisible();
  await page.keyboard.press("Enter");

  // Then the cell names the person linked
  await expect(cell).toContainText("Lorenza Thiel");
});
