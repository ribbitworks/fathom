// SPDX-License-Identifier: Apache-2.0

// UI tests of the top bar's Private menu: what it lists and offers, Submit and Discard confirming
// what they did, Submit putting focus back on Private while it stays, Show on Drafts, and the menu
// in a phone's width. The account's changes are shared with other tests, so the page's submit and
// discard are answered here rather than acting on them.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { privateButton } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// Opens the Private menu on People, answering how many changes it names.
async function openPrivate(page: Page): Promise<number> {
  await page.goto("/people");
  const button = privateButton(page);
  await expect(button).toBeVisible();
  const total = Number(/\d+/u.exec(String(await button.textContent()))?.[0]);
  await button.click();
  await expect(page.getByRole("menu")).toBeVisible();
  return total;
}

const changes = (total: number) =>
  `${String(total)} change${total === 1 ? "" : "s"}`;

test("lists the private changes, and submits them, putting focus back on Private when some are left", async ({
  page,
}) => {
  // One is submitted and the rest need another role, so Private stays.
  await page.route("**/api/unpublished/publish", (route) =>
    route.fulfill({ json: { total: 1, left: 2 } }),
  );

  // When the Private menu is opened
  const total = await openPrivate(page);

  // Then it is headed, says who sees the changes, and offers Submit, Show on Drafts and Discard
  const menu = page.getByRole("menu");
  await expect(menu).toContainText("Private changes");
  await expect(menu).toContainText(
    "Nobody else sees these changes until they're submitted.",
  );
  await expect(menu.getByRole("menuitem")).toHaveText([
    `Submit ${changes(total)} for approval…`,
    "Show on Drafts",
    `Discard ${changes(total)}…`,
  ]);

  // When Submit is chosen
  await menu
    .getByRole("menuitem", { name: `Submit ${changes(total)} for approval…` })
    .click();

  // Then a notification says what was left, and focus is back on Private
  await expect(
    page.getByText("Submitted 1 change. 2 need another role.").last(),
  ).toBeVisible();
  await expect(privateButton(page)).toBeFocused();
});

test("discards them all once asked", async ({ page }) => {
  await page.route("**/api/unpublished/discard", (route) =>
    route.fulfill({ json: { total: 3 } }),
  );
  const total = await openPrivate(page);

  // When Discard is chosen
  await page
    .getByRole("menuitem", { name: `Discard ${changes(total)}…` })
    .click();

  // Then it asks first
  const dialog = page.getByRole("dialog", {
    name: `Discard ${changes(total)}?`,
  });
  await expect(dialog).toContainText(
    "The private changes are discarded. This cannot be undone.",
  );

  // When Discard is chosen there
  await dialog.getByRole("button", { name: "Discard" }).click();

  // Then a notification says so
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Discarded 3 changes.").last()).toBeVisible();
});

test("shows the changes on the Drafts page's Private tab", async ({ page }) => {
  await openPrivate(page);

  await page.getByRole("menuitem", { name: "Show on Drafts" }).click();

  await expect(page).toHaveURL(/\/drafts\?.*tab=unpublished/u);
  await expect(page.getByRole("tab", { name: /^Private/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("keeps the menu within a phone's width", async ({ page }) => {
  const phoneWidth = 350;
  await page.setViewportSize({ width: phoneWidth, height: 800 });
  await openPrivate(page);

  const box = await page.getByRole("menu").boundingBox();
  expect(Number(box?.x)).toBeGreaterThanOrEqual(0);
  expect(Number(box?.x) + Number(box?.width)).toBeLessThanOrEqual(phoneWidth);
});
