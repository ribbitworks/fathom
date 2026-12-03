// SPDX-License-Identifier: Apache-2.0

// UI tests of columns added to Projects, Customers and Milestones: adding one, refusing then saving a
// value in its cell, and filling one in for a new milestone in its project's details.

import type { Page } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  changesSent,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

let before: ReadonlySet<string>;
test.beforeEach(async ({ page }) => {
  before = await unpublishedKeys(page);
});
test.afterEach(async ({ page }) => {
  expect.soft(await settleChangesSince(page, before, "discard")).toBe(true);
});

async function openTab(page: Page, tab: string) {
  await page.goto(`/projects?tab=${tab.toLowerCase()}`);
  await expect(page.getByRole("grid", { name: tab })).toBeVisible();
}

// A Number column added to the tab shown through New column.
async function addNumberColumn(page: Page, name: string) {
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Number", exact: true }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as { field: { id: string } };
  await expect(dialog).toHaveCount(0);
  return field;
}

// New milestone, opened from a project's details, with a Number column added to Milestones.
async function newMilestoneWithCost(page: Page) {
  await openTab(page, "Milestones");
  const name = `Fictional Cost ${String(Date.now())}`;
  await addNumberColumn(page, name);
  await openTab(page, "Projects");
  await page.getByRole("row", { name: /^Crane Control/u }).hover();
  await page
    .getByRole("button", { name: "Show details of Crane Control" })
    .click();
  await page.getByRole("button", { name: "Add milestone" }).click();
  return { name, dialog: page.getByRole("dialog", { name: "New milestone" }) };
}

for (const { tab, row } of [
  { tab: "Projects", row: "Crane Control" },
  { tab: "Customers", row: "Bluefin Harbour Authority" },
  { tab: "Milestones", row: "Pilot release" },
]) {
  test(`adds a column to ${tab}, refuses words in its number, then keeps a number`, async ({
    page,
  }) => {
    // Given a Number column added to the tab
    await openTab(page, tab);
    const name = `Fictional Score ${String(Date.now())}`;
    const { id } = await addNumberColumn(page, name);

    // When words are typed in a record's cell
    const cell = page
      .getByRole("row", { name: row })
      .locator(`[id^="cell-"][id$="-${id}"]`);
    await cell.focus();
    await page.keyboard.type("many");
    await page.keyboard.press("Enter");

    // Then they are refused, the editor kept open with what was typed
    await expect(
      page.getByText(`Type a number for ${name}, such as 1234.5`),
    ).toBeVisible();
    const editor = page.getByRole("textbox", { name });
    await expect(editor).toBeFocused();
    await expect(editor).toHaveValue("many");

    // And a number, typed in their place, is kept once the page is read again
    const saved = page.waitForResponse(
      (response) => response.request().method() === "PUT",
    );
    await editor.fill("12");
    await page.keyboard.press("Enter");
    expect((await saved).ok()).toBe(true);
    await openTab(page, tab);
    await expect(cell).toContainText("12");
  });
}

test("refuses words in a number under New milestone's Columns, then keeps the number", async ({
  page,
}) => {
  // Given a Number column on Milestones, and New milestone open from a project's details
  const { name, dialog } = await newMilestoneWithCost(page);
  await dialog.getByRole("textbox", { name: /^Name/u }).fill("Quay trial");
  await dialog.getByRole("textbox", { name: "Date" }).fill("2027-03-01");
  const changes = changesSent(page);

  // When words are typed in the column and it is added
  const cost = dialog.getByRole("textbox", { name });
  await cost.fill("many");
  await dialog.getByRole("button", { name: "Add milestone" }).click();

  // Then they are refused under the field, with focus in it and nothing sent
  await expect(
    dialog.getByText(`Type a number for ${name}, such as 1234.5`),
  ).toBeVisible();
  await expect(cost).toBeFocused();
  expect(changes).toEqual([]);

  // And a number, typed in their place, is saved with the milestone by Enter
  await cost.fill("12");
  await cost.press("Enter");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Actions for Quay trial" }).click();
  await page.getByRole("menuitem", { name: "Edit…" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Edit milestone" })
      .getByRole("textbox", { name }),
  ).toHaveValue("12");
});

test("keeps New milestone's buttons in view where its fields are taller than the window", async ({
  page,
}) => {
  // Given New milestone, with an added column
  const { dialog } = await newMilestoneWithCost(page);

  // When the window is too short for its fields
  await page.setViewportSize({ width: 1280, height: 400 });

  // Then its main button is wholly in view, with the title
  await expect(
    dialog.getByRole("button", { name: "Add milestone" }),
  ).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByText("New milestone")).toBeInViewport({ ratio: 1 });
});

test("asks before New milestone is left with something typed under Columns", async ({
  page,
}) => {
  // Given a value typed under New milestone's Columns
  const { name, dialog } = await newMilestoneWithCost(page);
  const cost = dialog.getByRole("textbox", { name });
  await cost.fill("12");

  // When Cancel is chosen
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Then it asks, and Keep adding goes back to the field with its value
  await page.getByRole("button", { name: "Keep adding" }).click();
  await expect(cost).toBeFocused();
  await expect(cost).toHaveValue("12");
});
