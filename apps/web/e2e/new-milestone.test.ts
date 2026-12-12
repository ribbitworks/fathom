// SPDX-License-Identifier: Apache-2.0

// UI tests of New milestone on Milestones: Add shows the milestone's details at once, before the
// server answers.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { holdSending } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("shows a milestone's details as soon as New milestone adds it", async ({
  page,
}) => {
  // Given Milestones filtered to a project, New milestone filled in, and the server's answer held
  await page.goto("/projects?tab=projects");
  await page
    .getByRole("grid", { name: "Projects" })
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Show on Milestones" }).click();
  await page.getByRole("button", { name: "New milestone" }).click();
  const form = page.getByRole("region", { name: "New milestone" });
  const name = `Handover ${String(Date.now())}`;
  await form.getByRole("textbox", { name: "Name" }).fill(name);
  await form.getByRole("textbox", { name: /^Due/ }).fill("2030-09-01");
  const answer = await holdSending(page, "/api/milestones");

  // When it is added
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then its details show while it saves, and its key once saved
  const panel = page.getByRole("region", { name });
  await expect(panel).toBeVisible();
  await expect(form).toBeHidden();
  answer();
  await expect(
    panel.getByRole("button", { name: /^#MILESTONE-/ }),
  ).toBeVisible();
  await panel.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Discard private change" }).click();
  await expect(panel).toBeHidden();
});
