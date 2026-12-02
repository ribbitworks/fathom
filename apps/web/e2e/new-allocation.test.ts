// SPDX-License-Identifier: Apache-2.0

// UI tests of New allocation on Capacity's Allocations: opened from a row's menu, refusing Add with
// no work, then saving a feature chosen as a draft and closing; and opened from a month's pencil or
// Enter on its cell.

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

test("opens New allocation from a month's pencil, from that month, and Enter on the cell after", async ({
  page,
}) => {
  // Given a person's month cell, pointed at
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  const row = grid.getByRole("row").nth(2);
  await row.locator("td[data-opens]").nth(2).hover();
  // Its pencil, the only one in the grid
  const pencil = grid.getByRole("button", {
    name: /^New allocation for .* from /,
  });
  await expect(pencil).toHaveCount(1);
  const label = String(await pencil.getAttribute("aria-label"));
  const month = label.slice(label.lastIndexOf(" from ") + " from ".length);

  // When its pencil is selected
  await pencil.click();

  // Then New allocation opens from that month, its cursor in Work
  const form = page.getByRole("region", { name: "New allocation" });
  await expect(form.getByRole("combobox", { name: "Work" })).toBeFocused();
  const from = await form.getByLabel("From", { exact: true }).inputValue();
  expect(
    new Date(`${from}-01T12:00:00Z`).toLocaleString("en", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }),
  ).toBe(month);

  // And once it's cancelled, Enter on the cell, which has focus again, opens it again
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("region", { name: "New allocation" }),
  ).toBeVisible();
});
