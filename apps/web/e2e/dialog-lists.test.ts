// SPDX-License-Identifier: Apache-2.0

// UI tests of drop-down lists in a dialog: each stays shut until it's used, so none covers the rest.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openDetailsOf } from "./test-details.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens a release's cycles with no list open, so Last cycle opens its own", async ({
  page,
}) => {
  // Given Harbor 3's details
  await page.goto("/releases");
  await page.getByRole("tab", { name: "Releases" }).click();
  await openDetailsOf(page, "Harbor 3");

  // When its cycles are opened for changing
  await page.getByRole("button", { name: "Change Cycles" }).click();

  // Then First cycle has the focus, with its list shut
  const dialog = page.getByRole("dialog");
  const first = dialog.getByRole("combobox", { name: "First cycle" });
  await expect(first).toBeFocused();
  await expect(first).toHaveAttribute("aria-expanded", "false");

  // And selecting Last cycle opens Last cycle's own list
  await dialog.getByRole("combobox", { name: "Last cycle" }).click();
  await expect(page.getByRole("listbox", { name: "Last cycle" })).toBeVisible();
  await expect(page.getByRole("listbox", { name: "First cycle" })).toBeHidden();
});
