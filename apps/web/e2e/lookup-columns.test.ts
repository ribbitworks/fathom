// SPDX-License-Identifier: Apache-2.0

// UI tests of a lookup column: adding one on Activities through New column, following the seeded For
// customer and For feature columns, and its cells showing each linked record's words.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

let before: ReadonlySet<string>;
test.beforeEach(async ({ page }) => {
  before = await unpublishedKeys(page);
});
test.afterEach(async ({ page }) => {
  expect.soft(await settleChangesSince(page, before, "discard")).toBe(true);
});

test("adds a lookup through For customer, showing each activity's customer's name", async ({
  page,
}) => {
  // Given the Product Manager in New column on Activities
  await page.goto("/activities");
  const table = page.getByRole("grid", { name: "Activities" });
  await expect(table).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  const name = `Fictional Customer ${String(Date.now())}`;
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);

  // When Lookup is chosen
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Lookup", exact: true }).click();

  // Then it follows the table's Record column, For customer
  await expect(
    dialog.getByRole("combobox", { name: "Record column" }),
  ).toHaveValue("For customer");

  // When it shows the customer's Name and is added
  await dialog.getByRole("combobox", { name: "Shows" }).click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/activities/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as {
    field: { id: string; type: string };
  };
  await expect(dialog).toHaveCount(0);
  expect(field.type).toBe("lookup");

  // Then Data migration's cell names its customer
  await page
    .getByRole("textbox", { name: "Search activities" })
    .fill("Data migration");
  const cell = table
    .getByRole("row", { name: /^Data migration / })
    .locator(`[id^="cell-"][id$="-${field.id}"]`);
  await expect(cell).toHaveText("Bluefin Harbour Authority");
});

test("adds a lookup of a feature's release, reading as the feature's own", async ({
  page,
}) => {
  // Given the release Features shows for the feature Data migration is for
  await page.goto("/features");
  await page
    .getByRole("textbox", { name: "Search features" })
    .fill("Offline Sync");
  const release = await page
    .getByRole("grid", { name: "Features" })
    .getByRole("row", { name: /^Offline Sync / })
    .locator('[id^="cell-"][id$="-release"]')
    .first()
    .textContent();
  expect(release).toBeTruthy();

  // When a lookup following For feature shows Release on Activities
  await page.goto("/activities");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog
    .getByRole("textbox", { name: "Name", exact: true })
    .fill(`Fictional Release ${String(Date.now())}`);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Lookup", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Record column" }).click();
  await page.getByRole("option", { name: "For feature", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Shows" }).click();
  await page.getByRole("option", { name: "Release", exact: true }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/activities/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const { field } = (await response.json()) as { field: { id: string } };

  // Then Data migration's cell names that release
  await page
    .getByRole("textbox", { name: "Search activities" })
    .fill("Data migration");
  await expect(
    page
      .getByRole("grid", { name: "Activities" })
      .getByRole("row", { name: /^Data migration / })
      .locator(`[id^="cell-"][id$="-${field.id}"]`),
  ).toHaveText(release ?? "");
});
