// SPDX-License-Identifier: Apache-2.0

// UI tests of names refused for a hidden character that turns the words after it round: a person's
// name in its People cell, and a team's name on the Org chart.

import { plainTextNeeded } from "@fathom/shared";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("refuses a person's name with a hidden character in its cell, saving nothing", async ({
  page,
}) => {
  // Given a person's name cell on People, being edited
  await page.goto("/people");
  const changes = changesSent(page);
  await page.locator("[data-names-details]").first().click();
  await page.keyboard.press("Enter");
  const editor = page.getByRole("textbox", { name: "Name" });

  // When the name is given a character that turns the words after it round
  await editor.press("End");
  await editor.pressSequentially("\u202Eab");
  await page.keyboard.press("Tab");

  // Then the reason shows under the cell, and nothing is sent
  await expect(page.getByRole("alert")).toHaveText(plainTextNeeded);
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  expect(changes).toEqual([]);
  await page.keyboard.press("Escape");
});

test("refuses a team's name with a hidden character under its field, saving nothing", async ({
  page,
}) => {
  // Given a manager's team being renamed on the Org chart
  await page.goto("/org-chart");
  const changes = changesSent(page);
  await page
    .getByRole("button", { name: /^Rename /u })
    .first()
    .click();
  const field = page.getByRole("textbox", { name: "Team name" });

  // When the name given holds a character that turns the words after it round
  await field.fill("Fictional \u202Ecrew");
  await page.getByRole("button", { name: "Save" }).click();

  // Then the reason shows under the field, which keeps the focus, and nothing is sent
  await expect(page.getByText(plainTextNeeded)).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  expect(changes).toEqual([]);
});
