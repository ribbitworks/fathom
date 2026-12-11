// SPDX-License-Identifier: Apache-2.0

// UI tests of a saved view keeping the day or month a page shows: saved with Keep this day, it names
// the day beside it and opens on that day from today, chosen from the keyboard, it keeps focus on the
// Views button, and People or Capacity opened again from the menu opens on its day or month.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const earlier = "2026-01-15";
// A day as People's count and the Views menu name it, such as Jan 15, 2026.
const namedDay = /[A-Z][a-z]{2} \d{1,2}, \d{4}/u;
// A month as Capacity's count and the Views menu name it, such as Jan 2027.
const namedMonth = /[A-Z][a-z]{2} \d{4}/u;

test("opens a view saved with Keep this day on that day", async ({ page }) => {
  // Given the Engineering Director on People on an earlier day, searching
  await page.goto(`/people?day=${earlier}&search=a`);
  await page.getByRole("button", { name: /^Views/u }).click();
  await page.getByRole("menuitem", { name: "Save view…" }).click();

  // When the view is saved with Keep this day
  const dialog = page.getByRole("dialog", { name: "Save view" });
  const keep = dialog.getByRole("checkbox", { name: "Keep this day" });
  await expect(keep).not.toBeChecked();
  await keep.check();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Mid January");
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(dialog).toBeHidden();

  // Then, from today, the view is named with its day and opens on it
  await page.goto("/people?search=b");
  await page.getByRole("button", { name: /^Views/u }).click();
  const kept = page.getByRole("menuitem", {
    name: /^Mid January\b.*Jan 15, 2026/u,
  });
  await expect(kept).toBeVisible();
  await kept.click();
  await expect(page).toHaveURL(new RegExp(`day=${earlier}`, "u"));

  // And, deleted, it leaves nothing for the next run
  await page.getByRole("button", { name: /^Views/u }).click();
  await page.getByRole("menuitem", { name: "Delete view" }).click();
  await expect(page.getByText("Deleted the Mid January view.")).toBeVisible();
});

test("leaves focus on the Views button once a view moves People to its day", async ({
  page,
}) => {
  // Given People on today, with the Views menu opened from the keyboard
  await page.goto("/people");
  const count = page.getByRole("status").filter({ hasText: "people" });
  await page.getByRole("button", { name: /^Views/u }).focus();
  await page.keyboard.press("Enter");
  const view = page.getByRole("menuitem", { name: /^Next reorganization/u });
  await expect(view).toContainText(namedDay);
  const [day] = namedDay.exec((await view.textContent()) ?? "") ?? [""];
  await expect(count).not.toContainText(` on ${day}`);

  // When the view kept on that later day is chosen from the keyboard, and People draws the day
  await view.focus();
  await page.keyboard.press("Enter");
  await expect(count).toContainText(` on ${day}`);

  // Then focus is on the Views button, not left on the page
  await expect(
    page.getByRole("button", { name: "Views: Next reorganization" }),
  ).toBeFocused();
});

// Chooses the saved view named, which names its day or month in the Views menu, returning it.
async function chooseKept(page: Page, name: RegExp, named: RegExp) {
  await page.getByRole("button", { name: /^Views/u }).click();
  const view = page.getByRole("menuitem", { name });
  await expect(view).toContainText(named);
  const [kept] = named.exec((await view.textContent()) ?? "") ?? [""];
  await view.click();
  return kept;
}

// Opens another page from the left-hand menu, then the page shown again.
async function reopenFromMenu(page: Page, other: string, shown: string) {
  await page.getByRole("link", { name: other, exact: true }).click();
  await page.waitForURL((url) => url.pathname === `/${other.toLowerCase()}`);
  await page.getByRole("link", { name: shown, exact: true }).click();
}

// Clears the view applied, so the page keeps no last view for the next run.
async function clearView(page: Page) {
  await page.getByRole("button", { name: /^Views/u }).click();
  await page.getByRole("menuitem", { name: "Clear view" }).click();
  await expect(page.getByRole("button", { name: "Views" })).toBeVisible();
}

test("reopens People on the day of its last view, from the menu", async ({
  page,
}) => {
  // Given People moved to the day of the view kept on a later one
  await page.goto("/people");
  const count = page.getByRole("status").filter({ hasText: "people" });
  const day = await chooseKept(page, /^Next reorganization/u, namedDay);
  await expect(count).toContainText(` on ${day}`);

  // When Capacity is opened from the menu, then People
  await reopenFromMenu(page, "Capacity", "People");

  // Then People opens on the view's day again
  await expect(count).toContainText(` on ${day}`);
  await expect(
    page.getByRole("button", { name: "Views: Next reorganization" }),
  ).toBeVisible();

  // And Today still moves it to today, keeping the view
  await page.getByRole("button", { name: "Today" }).click();
  await expect(count).not.toContainText(` on ${day}`);
  await expect(page).not.toHaveURL(/day=/u);
  await clearView(page);
});

test("reopens Capacity on the month of its last view, from the menu", async ({
  page,
}) => {
  // Given Capacity moved to the month of the view kept on a later one
  await page.goto("/capacity");
  const count = page.getByRole("status").filter({ hasText: "people" });
  const month = await chooseKept(page, /^Next quarter/u, namedMonth);
  await expect(count).toContainText(`${month}: `);

  // When People is opened from the menu, then Capacity
  await reopenFromMenu(page, "People", "Capacity");

  // Then Capacity opens on the view's month again
  await expect(count).toContainText(`${month}: `);
  await clearView(page);
});
