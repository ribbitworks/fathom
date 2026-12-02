// SPDX-License-Identifier: Apache-2.0

// UI tests of New allocation on Capacity's Allocations: opened from a row's menu, refusing Add with
// no work, then saving a feature chosen as a draft and closing.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The account's unpublished changes before each test, so only the test's own are discarded after it.
let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  await page.goto("/capacity?mode=allocations");
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

test("refuses New allocation with no work, then saves a feature chosen as a draft", async ({
  page,
}) => {
  // Given the Engineering Director's New allocation, from the first row's menu
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  const row = grid.getByRole("row").nth(2);
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "New allocation" }).click();
  const form = page.getByRole("region", { name: "New allocation" });
  await expect(form.getByRole("combobox", { name: "Work" })).toBeFocused();

  // When it's added with no work
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then Work is named as needed, and nothing is sent
  await expect(form.getByText("Work needed")).toBeVisible();

  // And once a feature is chosen and it's added, the change is saved and the form closes
  await form.getByRole("combobox", { name: "Work" }).click();
  await page.getByRole("option").first().click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/allocations/changes"),
  );
  await form.getByRole("button", { name: "Add", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(form).toHaveCount(0);
});
