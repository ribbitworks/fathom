// SPDX-License-Identifier: Apache-2.0

// UI tests of side panels stacked one above the other: a panel under another, maximized, takes the
// whole column, from the top of the table beside it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1440, height: 900 },
});

test("starts a maximized panel level with the table, leaving no gap above it", async ({
  page,
}) => {
  // Given People with a New person form, and Metrics opened under it
  await page.goto("/people");
  const grid = page.getByRole("grid", { name: "People" });
  await expect(grid).toBeVisible();
  await page.getByRole("button", { name: "New person" }).click();
  await page.getByRole("button", { name: "Metrics", exact: true }).click();

  // When Metrics is maximized
  await page.getByRole("button", { name: "Maximize metrics" }).click();
  const restore = page.getByRole("button", { name: "Restore metrics" });
  await expect(restore).toBeVisible();

  // Then its panel starts where the table does
  const panel = page.getByRole("region", { name: "Metrics" });
  const panelTop = async () => (await panel.boundingBox())?.y ?? 0;
  const tableTop = (await grid.boundingBox())?.y ?? 0;
  // Within a pixel, since the panel's and the table's edges round apart.
  await expect
    .poll(async () => Math.abs((await panelTop()) - tableTop))
    .toBeLessThanOrEqual(1);
});
