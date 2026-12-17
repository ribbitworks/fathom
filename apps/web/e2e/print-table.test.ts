// SPDX-License-Identifier: Apache-2.0

// UI tests of a table on paper: printing it draws every row, over as many pages as they take.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("prints a table longer than a page over several pages", async ({
  page,
}) => {
  // Given People, with more rows than a page holds
  await page.goto("/people");
  await expect(page.getByRole("grid")).toBeVisible();

  // When it is printed
  const pdf = await page.pdf();

  // Then it runs on past the first page
  const pages = pdf.toString("latin1").match(/\/Type \/Page\b/gu) ?? [];
  expect(pages.length).toBeGreaterThan(1);
});
