// SPDX-License-Identifier: Apache-2.0

// UI tests of New person on People: Add shows the person's details at once, before the server
// answers.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { holdSending } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("shows a person's details as soon as New person adds them", async ({
  page,
}) => {
  // Given New person filled in, and the server's answer held
  await page.goto("/people");
  await page.getByRole("button", { name: "New person" }).click();
  const form = page.getByRole("region", { name: "New person" });
  const name = `Fictional Arrival ${String(Date.now())}`;
  const id = `EMP-${String(Date.now())}`;
  await form.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await form.getByRole("textbox", { name: "ID", exact: true }).fill(id);
  // The seed drafts renaming Level to Grade, and requiring it.
  for (const required of [/^Change Position$/u, /^Change (Grade|Level)$/u]) {
    await form.getByRole("button", { name: required }).click();
    await page.getByRole("listbox").getByRole("option").first().click();
  }
  const answer = await holdSending(page, "/api/people");

  // When they are added
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then their details show while they save, and stay once saved
  const panel = page.getByRole("region", { name });
  await expect(panel).toBeVisible();
  await expect(form).toBeHidden();
  await expect(panel).toContainText(id);
  answer();
  await expect(page).toHaveURL((url) => url.href.includes(id));
  await expect(panel).toContainText(id);
  await panel
    .getByRole("button", { name: `Actions for ${name}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Discard private change" }).click();
  await expect(panel).toBeHidden();
});
