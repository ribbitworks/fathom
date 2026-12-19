// SPDX-License-Identifier: Apache-2.0

// UI tests of the column dialog asking before it discards what was typed in it, and of Esc in a dialog
// that has lost focus.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

// Takes focus off whatever has it, as a button turned off while it saves does.
const focusOnPage = (page: Page) => page.locator(":focus").blur();

test("asks before Esc discards a new column, keeps it on Keep adding, and discards it on Discard", async ({
  page,
}) => {
  // Given the Product Manager's New column dialog, with a name typed
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column", exact: true });
  const name = dialog.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("Fictional Tier");

  // When Esc is pressed, the question asks, and Keep adding keeps what was typed
  await page.keyboard.press("Escape");
  const question = page.getByRole("dialog", {
    name: "Discard the new column?",
  });
  await expect(question).toHaveCSS("opacity", "1");
  await question.getByRole("button", { name: "Keep adding" }).click();
  await expect(question).toBeHidden();
  await expect(name).toHaveValue("Fictional Tier");

  // Then Cancel asks again, and Discard closes the dialog
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("columnheader", { name: /Fictional Tier/u }),
  ).toHaveCount(0);
});

test("asks before Esc discards a new column once the server has refused it", async ({
  page,
}) => {
  // Given a new column refused after Add column was clicked, so its button took the focus with it
  await page.route(/\/api\/features\/columns$/u, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 409,
          json: { worded: true, error: "Fictional refusal" },
        })
      : route.continue(),
  );
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column", exact: true });
  await dialog
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Fictional Tier");
  await dialog.getByRole("button", { name: "Add column" }).click();
  await expect(dialog.getByText("Fictional refusal")).toBeVisible();

  // When Esc is pressed
  await page.keyboard.press("Escape");

  // Then the question asks
  const question = page.getByRole("dialog", {
    name: "Discard the new column?",
  });
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
});

test("asks before Esc discards a new column kept after a click outside", async ({
  page,
}) => {
  // Given a new column kept, once a click outside its dialog asked
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column", exact: true });
  await dialog
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Fictional Tier");
  await page.mouse.click(10, 500);
  const question = page.getByRole("dialog", {
    name: "Discard the new column?",
  });
  await question.getByRole("button", { name: "Keep adding" }).click();
  await expect(question).toBeHidden();

  // When Esc is pressed, the question asks again, and another Esc closes it though focus is on the page
  await page.keyboard.press("Escape");
  await expect(question).toHaveCSS("opacity", "1");
  await focusOnPage(page);
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(dialog).toBeVisible();

  // Then Discard closes the dialog
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
});

test("closes New page and New release with Esc though focus is on the page", async ({
  page,
}) => {
  await page.goto("/releases");
  for (const name of ["New page", "New release"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog).toBeVisible();
    await focusOnPage(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});
