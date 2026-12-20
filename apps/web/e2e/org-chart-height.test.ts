// SPDX-License-Identifier: Apache-2.0

// UI tests of the Org chart's height: with its date row, the chart and the panels beside it fill the
// window and no more, so a note's Save is in view without scrolling the page.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1440, height: 1000 },
});

test("fits the chart and a note open beside it to the window", async ({
  page,
}) => {
  // Given the Org chart, with its date row, and Lorenza Thiel's Onboarding note open beside it
  await page.goto("/org-chart");
  await expect(page.getByRole("textbox", { name: "Date" })).toBeVisible();
  await page.getByText("Lorenza Thiel", { exact: true }).first().click();
  await page.getByText("Onboarding", { exact: true }).first().click();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeVisible();

  // Then the page is no taller than the window, and Save is in it
  expect(
    await page.evaluate<number>(
      "document.documentElement.scrollHeight - window.innerHeight",
    ),
  ).toBeLessThanOrEqual(0);
  await expect(save).toBeInViewport({ ratio: 1 });
});
