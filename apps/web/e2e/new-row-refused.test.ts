// SPDX-License-Identifier: Apache-2.0

// UI tests of a new row the server refuses: the reason shows under the row, with focus in it, and
// nothing is added.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("names under a new row the server's refusal of a name another customer has, with focus in the row", async ({
  page,
}) => {
  // Given the empty row of Customers, and the name of a customer listed
  const noted = await unpublishedKeys(page);
  await page.goto("/projects?tab=customers");
  const table = page.getByRole("grid", { name: "Customers" });
  const taken = (
    await table
      .getByRole("row")
      .nth(1)
      .getByRole("gridcell")
      .first()
      .innerText()
  ).trim();
  const newRow = table.getByRole("row", { name: "New customer" });
  await newRow.getByRole("gridcell").first().click();

  // When that name is typed in the empty row and added
  await page.keyboard.type(taken);
  await page.keyboard.press("Enter");

  // Then the refusal shows under the row, with focus in it, and nothing is added
  const refused = table.getByRole("row", { name: "New customer" }).first();
  await expect(refused).toContainText("Another customer has that name.", {
    timeout: 15_000,
  });
  await expect(page.locator("#cell-new-0-name")).toBeFocused();
  expect((await unpublishedKeys(page)).size).toBe(noted.size);
});
