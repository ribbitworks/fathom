// SPDX-License-Identifier: Apache-2.0

// UI tests of the details of someone People doesn't list: where focus goes once they close.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const unlistedId = "NOBODY-1";

test("puts focus in the table when the details of someone People doesn't list are closed", async ({
  page,
}) => {
  // Given People with the details of an ID it doesn't list open
  await page.goto(`/people?open=${unlistedId}`);
  await expect(
    page.getByText(`Nobody in People has the ID ${unlistedId}.`),
  ).toBeVisible();

  // When the details are closed
  await page.getByRole("button", { name: "Close details" }).click();

  // Then focus is in People's table
  await expect(
    page.getByRole("grid", { name: "People" }).locator("[role=gridcell]:focus"),
  ).toHaveCount(1);
});
