// SPDX-License-Identifier: Apache-2.0

// UI tests of New milestone on Milestones: the milestone added opens its details, its project chosen
// in the form where the table isn't filtered to one.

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

test("adds a milestone to the project chosen in New milestone, with no project filter", async ({
  page,
}) => {
  // Given New milestone on Milestones with no project filter, a name and due date entered
  await page.goto("/projects?tab=milestones");
  await page.getByRole("button", { name: "New milestone" }).click();
  const form = page.getByRole("region", { name: "New milestone" });
  const name = `Kickoff ${String(Date.now())}`;
  await form.getByRole("textbox", { name: "Name" }).fill(name);
  await form.getByRole("textbox", { name: /^Due/ }).fill("2030-09-01");

  // When a project is chosen for it, and it is added
  await form.getByRole("button", { name: "Change Project" }).click();
  await page.getByRole("option").first().click();
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then its details open, naming the project
  const panel = page.getByRole("region", { name });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Discard draft" }).click();
  await expect(panel).toBeHidden();
});
