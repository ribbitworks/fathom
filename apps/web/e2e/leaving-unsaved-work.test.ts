// SPDX-License-Identifier: Apache-2.0

// UI tests of leaving unsaved work: a note being written or a new row half filled in, for another
// page or tab, and a new role's or account's dialog with a name typed, each asked about first. Each
// discards what it typed. An account's roles only ticked again in another order ask nothing.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { clickTwice, nameCell } from "./test-details.ts";

test.use({
  storageState: signedInAs("productManager"),
  reducedMotion: "reduce",
});

const sidebarLink = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test("asks about a note being written before another page, keeping it with Keep writing", async ({
  page,
}) => {
  // Given a note being written from Offline Sync's cell on Features
  await page.goto("/features");
  const row = page
    .getByRole("row")
    .filter({ has: nameCell(page, "Offline Sync") });
  await clickTwice(page, row.locator('[id$="-note"]'));
  const writing = page
    .getByRole("region", { name: "Notes for Offline Sync" })
    .getByRole("textbox", { name: "Note" });
  await expect(writing).toBeFocused();
  await page.keyboard.type("Fictional words");

  // When Projects is chosen in the left-hand menu
  await sidebarLink(page, "Projects").click();

  // Then the note is asked about, and Keep writing stays on Features with it
  const question = page.getByRole("dialog", {
    name: "Discard changes to the note?",
  });
  await question.getByRole("button", { name: "Keep writing" }).click();
  await expect(question).toBeHidden();
  await expect(page).toHaveURL(/\/features/u);
  await expect(writing).toContainText("Fictional words");

  // And Discard goes on to Projects
  await sidebarLink(page, "Projects").click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("grid", { name: "Projects" })).toBeVisible();
  await expect(page).toHaveURL(/\/projects/u);
});

for (const [way, leave, shown] of [
  [
    "another tab",
    (page: Page) => page.getByRole("tab", { name: "Customers" }).click(),
    "Customers",
  ],
  [
    "another page",
    (page: Page) => sidebarLink(page, "Features").click(),
    "Features",
  ],
] as const) {
  test(`asks about a half-filled new row before ${way}`, async ({ page }) => {
    // Given a milestone's name typed in Milestones' empty row
    await page.goto("/projects?tab=milestones");
    const name = page.locator('[id^="cell-new-"][id$="-name"]').first();
    await name.click();
    await page.keyboard.type("Fictional survey");
    await page.keyboard.press("Tab");

    // When another tab or page is chosen
    await leave(page);

    // Then the new milestone is asked about, and Keep adding keeps it
    const question = page.getByRole("dialog", {
      name: "Discard the new milestone?",
    });
    await question.getByRole("button", { name: "Keep adding" }).click();
    await expect(question).toBeHidden();
    await expect(page).toHaveURL(/tab=milestones/u);
    await expect(page.getByText("Fictional survey")).toBeVisible();

    // And Discard goes on without it
    await leave(page);
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("grid", { name: shown })).toBeVisible();
    await expect(page).not.toHaveURL(/tab=milestones/u);
  });
}

for (const [thing, path] of [
  ["role", "/roles"],
  ["account", "/accounts"],
] as const) {
  test.describe(`a new ${thing}`, () => {
    test.use({ storageState: signedInAs("fathomAdministrator") });

    test("asks before Esc leaves it, keeping it with Keep adding", async ({
      page,
    }) => {
      // Given a name typed in the new record's dialog
      await page.goto(path);
      await page.getByRole("button", { name: `New ${thing}` }).click();
      const dialog = page.getByRole("dialog", {
        name: `New ${thing}`,
        exact: true,
      });
      const name = dialog.getByRole("textbox", { name: "Name" });
      await name.fill("Fictional Planners");

      // When Esc is pressed
      await page.keyboard.press("Escape");

      // Then it is asked about, and Keep adding keeps it
      const question = page.getByRole("dialog", {
        name: `Discard the new ${thing}?`,
      });
      await question.getByRole("button", { name: "Keep adding" }).click();
      await expect(question).toBeHidden();
      await expect(name).toHaveValue("Fictional Planners");

      // And Discard closes it
      await page.keyboard.press("Escape");
      await question.getByRole("button", { name: "Discard" }).click();
      await expect(dialog).toBeHidden();
    });
  });
}

test.describe("an account's roles ticked again in another order", () => {
  test.use({ storageState: signedInAs("fathomAdministrator") });

  test("asks nothing on Cancel", async ({ page }) => {
    // Given the Feature Lead's Edit dialog, whose account holds Feature Lead and Engineering Manager
    await page.goto("/accounts");
    await nameCell(page, "Feature Lead").click();
    await page.getByRole("button", { name: "Edit…" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Feature Lead" });
    const featureLead = dialog.getByRole("checkbox", {
      name: /^Feature Lead/u,
    });

    // When Feature Lead is unticked, ticked again and chosen as the default, then Cancel chosen
    await featureLead.uncheck();
    await featureLead.check();
    await dialog.getByRole("radio", { name: "Feature Lead" }).check();
    await dialog.getByRole("button", { name: "Cancel" }).click();

    // Then the dialog closes without asking
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
