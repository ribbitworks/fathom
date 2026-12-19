// SPDX-License-Identifier: Apache-2.0

// UI tests of leaving unsaved work: a note being written or a new row half filled in, for another
// page or tab, and a role's dialog with a name typed, each asked about first. Each discards what it
// typed.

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
  await expect(page).toHaveURL(/\/projects/u);
});

for (const [way, leave] of [
  [
    "another tab",
    (page: Page) => page.getByRole("tab", { name: "Customers" }).click(),
  ],
  ["another page", (page: Page) => sidebarLink(page, "Features").click()],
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
    await expect(page).not.toHaveURL(/tab=milestones/u);
  });
}

test.describe("a role being added", () => {
  test.use({ storageState: signedInAs("fathomAdministrator") });

  test("asks before Esc leaves it, keeping it with Keep adding", async ({
    page,
  }) => {
    // Given a name typed in a new role
    await page.goto("/roles");
    await page.getByRole("button", { name: "New role" }).click();
    const dialog = page.getByRole("dialog", { name: "New role", exact: true });
    await dialog
      .getByRole("textbox", { name: "Name" })
      .fill("Fictional Planners");

    // When Esc is pressed
    await page.keyboard.press("Escape");

    // Then the new role is asked about, and Keep adding keeps it
    const question = page.getByRole("dialog", {
      name: "Discard the new role?",
    });
    await question.getByRole("button", { name: "Keep adding" }).click();
    await expect(question).toBeHidden();
    await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Fictional Planners",
    );

    // And Discard closes it
    await page.keyboard.press("Escape");
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(dialog).toBeHidden();
  });
});
