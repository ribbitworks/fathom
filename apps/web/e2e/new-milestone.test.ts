// SPDX-License-Identifier: Apache-2.0

// UI tests of New milestone on Milestones: the milestone added opens its details.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens a milestone's details once New milestone adds it", async ({
  page,
}) => {
  // Given Milestones filtered to a project, and New milestone filled in
  await page.goto("/projects?tab=projects");
  await page
    .getByRole("grid", { name: "Projects" })
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Show on Milestones" }).click();
  await page.getByRole("button", { name: "New milestone" }).click();
  const name = `Handover ${String(Date.now())}`;
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("textbox", { name: /^Due/ }).fill("2030-09-01");

  // When it is added
  await page.getByRole("button", { name: "Add", exact: true }).click();

  // Then its details open
  const panel = page.getByRole("region", { name });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Discard draft" }).click();
  await expect(panel).toBeHidden();
});
