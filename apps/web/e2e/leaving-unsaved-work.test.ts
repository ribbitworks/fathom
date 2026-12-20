// SPDX-License-Identifier: Apache-2.0

// UI tests of leaving unsaved work: a note, a message or a New form being written, or a new row half
// filled in, for another page or tab, asked about once, and a new role's or account's dialog with a
// name typed, asked about first. Each discards what it typed. An account's roles only ticked again in
// another order ask nothing.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { clickTwice, nameCell, openDetailsOf } from "./test-details.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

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
    const name = page.locator("#cell-new-0-name");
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

for (const [way, leave, chosen] of [
  [
    "another page",
    (page: Page) => sidebarLink(page, "Features").click(),
    (page: Page) => sidebarLink(page, "Features"),
  ],
  [
    "Back",
    (page: Page) => page.goBack(),
    (page: Page) =>
      page
        .getByRole("region", { name: "New project" })
        .getByRole("textbox", { name: "Name" }),
  ],
] as const) {
  test(`asks about a New form being filled in before ${way}`, async ({
    page,
  }) => {
    // Given a project's name typed in New project, opened after another page
    await page.goto("/features");
    await sidebarLink(page, "Projects").click();
    await page.getByRole("tab", { name: "Projects" }).click();
    await page.getByRole("button", { name: "New project" }).click();
    const name = page
      .getByRole("region", { name: "New project" })
      .getByRole("textbox", { name: "Name" });
    await name.fill("Fictional rollout");

    // When the page is left
    await leave(page);

    // Then the new project is asked about, and Keep adding keeps it, focus back on what was chosen,
    // or on Name for Back
    const question = page.getByRole("dialog", {
      name: "Discard the new project?",
    });
    await question.getByRole("button", { name: "Keep adding" }).click();
    await expect(question).toBeHidden();
    await expect(name).toHaveValue("Fictional rollout");
    await expect(chosen(page)).toBeFocused();

    // And Discard goes on without it
    await leave(page);
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("grid", { name: "Features" })).toBeVisible();
  });
}

test("asks about a message being written before another page", async ({
  page,
}) => {
  // Given a message being written in Mobile Approvals' discussion
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  await discussion.getByRole("button", { name: "Add message" }).click();
  await discussion
    .getByRole("textbox", { name: "Message" })
    .pressSequentially("Fictional words");

  // When Projects is chosen in the left-hand menu
  await sidebarLink(page, "Projects").click();

  // Then the message is asked about, and Discard goes on to Projects
  const question = page.getByRole("dialog", { name: "Discard the message?" });
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("grid", { name: "Projects" })).toBeVisible();
});

test("asks once about a New activity and a half-filled new row before a project's activities", async ({
  page,
}) => {
  // Given a project's name typed in Projects' empty row, and another in New activity, opened from
  // Crane Control's details
  await page.goto("/projects");
  await page.locator("#cell-new-0-name").click();
  await page.keyboard.type("Fictional rollout");
  await page.keyboard.press("Tab");
  await openDetailsOf(page, "Crane Control");
  const details = page.getByRole("region", { name: "Crane Control" });
  await details.getByRole("button", { name: "Add activity" }).click();
  await page
    .getByRole("region", { name: "New activity" })
    .getByRole("textbox", { name: "Name" })
    .fill("Fictional survey");

  // When Crane Control's activities are shown on Activities, and Discard once
  await details
    .getByRole("button", { name: "Activities, show on Activities" })
    .click();
  await page
    .getByRole("dialog", { name: "Discard the new activity?" })
    .getByRole("button", { name: "Discard" })
    .click();

  // Then Activities shows, asked nothing more
  await expect(page.getByRole("grid", { name: "Activities" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("asks once about a New form and a half-filled new row before another tab", async ({
  page,
}) => {
  // Given a milestone's name typed in Milestones' empty row, and another in New milestone
  await page.goto("/projects?tab=milestones");
  await page.locator("#cell-new-0-name").click();
  await page.keyboard.type("Fictional survey");
  await page.keyboard.press("Tab");
  await page
    .getByRole("button", { name: "New milestone", exact: true })
    .click();
  await page
    .getByRole("region", { name: "New milestone" })
    .getByRole("textbox", { name: "Name" })
    .fill("Fictional review");

  // When Customers is chosen, and Discard once
  await page.getByRole("tab", { name: "Customers" }).click();
  await page
    .getByRole("dialog", { name: "Discard the new milestone?" })
    .getByRole("button", { name: "Discard" })
    .click();

  // Then Customers shows, asked nothing more
  await expect(page.getByRole("grid", { name: "Customers" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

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
