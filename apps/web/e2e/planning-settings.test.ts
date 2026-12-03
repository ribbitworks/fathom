// SPDX-License-Identifier: Apache-2.0

// UI tests of the planning settings: a setting left empty is refused.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("refuses a planning setting left empty, saving nothing", async ({
  page,
}) => {
  // Given Hours a day open to change
  await page.goto("/planning-settings");
  const changes = changesSent(page);
  await page.getByRole("button", { name: "Change Hours a day" }).click();
  const hours = page.getByRole("textbox", { name: "Hours a day" });

  // When it is emptied and Enter pressed
  await hours.fill("");
  await hours.press("Enter");

  // Then it says what is needed, with the setting still open
  await expect(page.getByText("Hours a day needed")).toBeVisible();
  await expect(hours).toBeFocused();
  expect(changes).toEqual([]);
});
