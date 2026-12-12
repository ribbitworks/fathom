// SPDX-License-Identifier: Apache-2.0

// UI tests of a proposal's Effort: its features' total in grey, a typed one in its place with the
// total under it in the details, and the typed one cleared back to the total.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("types an Effort over the features' total, then clears it back to the total", async ({
  page,
}) => {
  // Given Ore Sorting Study, whose one feature is estimated at 2,000 hours, its total's tip saying
  // where it comes from
  await page.goto("/projects");
  await page.getByRole("tab", { name: "Proposals" }).click();
  const row = page.getByRole("row", { name: /Ore Sorting Study/ }).first();
  await expect(row).toContainText("2,000 h");
  await row.getByText("2,000 h", { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    /^Features: 2,000 hours\s*Partner Portal 2,000$/,
  );

  // And in its details
  await row.hover();
  await page
    .getByRole("button", { name: "Show details of Ore Sorting Study" })
    .click();
  const panel = page.getByRole("region", { name: "Ore Sorting Study" });
  const effort = panel
    .getByRole("term")
    .filter({ hasText: /^Effort$/ })
    .locator("xpath=following-sibling::dd[1]");
  await expect(effort).toHaveText("Features: 2,000 hours");

  // When 2,400 hours are typed in its place, and Enter pressed
  const saved = () =>
    page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().includes("/api/proposals/"),
    );
  await panel.getByRole("button", { name: "Change Effort" }).click();
  const field = panel.getByRole("textbox", { name: "Effort in hours" });
  await field.fill("2400");
  const typed = saved();
  await field.press("Enter");
  expect((await typed).request().postDataJSON()).toMatchObject({
    estimateHours: 2400,
  });

  // Then the details show it, with the features' total under it, its tip naming the feature
  await expect(effort).toContainText("2,400 hours");
  const total = effort.getByText("Features: 2,000 hours");
  await total.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Partner Portal 2,000");

  // And when the field's × clears it
  await panel.getByRole("button", { name: "Change Effort" }).click();
  await panel.getByRole("button", { name: "Clear Effort" }).click();
  const cleared = saved();
  await field.press("Enter");
  expect((await cleared).request().postDataJSON()).toMatchObject({
    estimateHours: null,
  });

  // Then the features' total shows again, alone
  await expect(effort).toHaveText("Features: 2,000 hours");
  await expect(row).toContainText("2,000 h");
});
