// SPDX-License-Identifier: Apache-2.0

// UI tests of the top bar's Private link: it opens the Drafts page's Private tab, keeping focus,
// and the browser's Back returns.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { privateLink } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("opens the Drafts page's Private tab, keeping focus, and Back returns", async ({
  page,
}) => {
  // Given People, with the account's private changes counted in the top bar
  await page.goto("/people");
  const link = privateLink(page);
  await expect(link).toBeVisible();

  // When Private is followed from the keyboard
  await link.focus();
  await page.keyboard.press("Enter");

  // Then the Drafts page shows its Private tab, and focus stays on Private
  await expect(page.getByRole("tab", { name: /^Private/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(link).toBeFocused();

  // When the browser goes back
  await page.goBack();

  // Then People is shown again
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
});
