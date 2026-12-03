// SPDX-License-Identifier: Apache-2.0

// UI tests of New allocation on Capacity's Allocations: opened from a row's menu, refusing Add with
// no work, then saving a feature chosen as a draft and closing; and opened from a month's pencil or
// Enter on its cell; and an allocation's details, from a click on its line, changing and ending it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changedShare } from "./test-allocations.ts";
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

test("allocates someone to a feature nobody is on yet, keeping the grid on screen", async ({
  page,
}) => {
  // Given New allocation, from the first row's menu
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  const row = grid.getByRole("row").nth(2);
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "New allocation" }).click();
  const form = page.getByRole("region", { name: "New allocation" });

  // When a feature no one is allocated to is picked and added
  await form
    .getByRole("combobox", { name: "Work" })
    .pressSequentially("Data Retention Controls");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then the form closes and the row names it
  await expect(form).toHaveCount(0);
  await expect(
    row
      .getByRole("button", { name: "Show details of Data Retention Controls" })
      .first(),
  ).toBeVisible();
});

test("highlights the work whose name is typed before work of a team with that name", async ({
  page,
}) => {
  // Given New allocation, from the first row's menu
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  const row = grid.getByRole("row").nth(2);
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "New allocation" }).click();
  const work = page
    .getByRole("region", { name: "New allocation" })
    .getByRole("combobox", { name: "Work" });
  await expect(work).toBeFocused();

  // When a word is typed that names one feature, and the team of others listed before it
  await work.pressSequentially("mobile");

  // Then the feature it names is first and highlighted, so Enter picks it
  await expect(page.getByRole("option").first()).toContainText(
    "Mobile Approvals",
  );
  await expect(page.locator("[data-combobox-selected]")).toContainText(
    "Mobile Approvals",
  );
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

test("opens an allocation's details from a click on its line, and ends it from there", async ({
  page,
}) => {
  // Given an allocation's line in the grid
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  const line = grid.getByRole("button", { name: /^Show details of / }).first();
  const work = String(await line.getAttribute("aria-label")).slice(
    "Show details of ".length,
  );

  // When it's clicked
  await line.click();

  // Then its details open, titled by its person and work, with its months
  const details = page
    .getByRole("region")
    .filter({ has: page.getByRole("heading", { name: "Months" }) })
    // The panel, before its own Months section.
    .first();
  await expect(details).toBeVisible();
  await expect(details.getByRole("heading").first()).toContainText(`: ${work}`);

  // And End, stacked under them, saves the end as a draft and closes
  await details.getByRole("button", { name: "End", exact: true }).click();
  const form = page.getByRole("region", { name: "End allocation" });
  await expect(form.getByLabel("Last month")).toBeFocused();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/allocations/changes"),
  );
  await form.getByRole("button", { name: "End", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(form).toHaveCount(0);
  await expect(details).toBeVisible();
});

test("changes an allocation's share from its details by keyboard, the details staying open", async ({
  page,
}) => {
  // Given an allocation's details, open from its line
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  await grid
    .getByRole("button", { name: /^Show details of / })
    .first()
    .click();
  const details = page
    .getByRole("region")
    .filter({ has: page.getByRole("heading", { name: "Months" }) })
    // The panel, before its own Months section.
    .first();

  // When Change opens, and another share is chosen from the keyboard
  const form = await changedShare(page, details);

  // Then Save sends the change, and the form closes, leaving the details open
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/allocations/changes"),
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(form).toHaveCount(0);
  await expect(details).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Change", exact: true }),
  ).toBeFocused();
});
