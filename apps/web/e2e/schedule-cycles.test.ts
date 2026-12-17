// SPDX-License-Identifier: Apache-2.0

// UI tests of a schedule's cycles: renaming them from a cycle where they already change.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";
import { openDetailsOf } from "./test-details.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("renames a schedule's cycles from one where their length changes", async ({
  page,
}) => {
  // Given Platform, whose quarters become half years
  const noted = await unpublishedKeys(page);
  await page.goto("/releases?tab=schedules");
  await openDetailsOf(page, "Platform");
  const panel = page.getByRole("region", { name: "Platform" });
  const half = panel.getByRole("row", { name: /6 months/u }).first();

  // When the names are changed from the first half year on
  await half.getByRole("button", { name: /^Change Duration of/u }).click();
  await page.getByRole("menuitem", { name: "This and later cycles…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Names" }).fill("Half {YY}.{N}");
  await dialog.getByRole("button", { name: "Change cycles" }).click();

  // Then the change is drafted
  await expect(dialog).toBeHidden();
  await expect(
    panel.getByRole("cell", { name: /^Half \d\d\.\d+/u }).first(),
  ).toBeVisible();
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});
