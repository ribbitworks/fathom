// SPDX-License-Identifier: Apache-2.0

// UI tests of a saved view keeping the day or month a page shows: saved with Keep this day, it names
// the day beside it and opens on that day from today, chosen from the keyboard, it keeps focus on the
// Views button, and People or Capacity opened again from the menu opens on its day or month. The day
// or month shown is part of the view: moving off it marks the view changed, the page reopens on it,
// Update view keeps it, and Clear view goes back to today.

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
  await expect(
    page.getByRole("button", { name: "Views", exact: true }),
  ).toBeVisible();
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

// The Views button, named after the view applied and marked when the view has changed.
const viewsButton = (page: Page, applied?: string, changed = false) =>
  page.getByRole("button", {
    name: `Views${applied === undefined ? "" : `: ${applied}`}${changed ? ", changed" : ""}`,
    exact: true,
  });

test("marks People's view changed once moved off its day, and reopens on today", async ({
  page,
}) => {
  // Given People on the view kept on a later day
  await page.goto("/people");
  const count = page.getByRole("status").filter({ hasText: "people" });
  const day = await chooseKept(page, /^Next reorganization/u, namedDay);
  await expect(count).toContainText(` on ${day}`);
  await expect(viewsButton(page, "Next reorganization")).toBeVisible();

  // When Today is chosen
  await page.getByRole("button", { name: "Today" }).click();

  // Then People shows today, and the view is marked changed
  await expect(count).not.toContainText(` on ${day}`);
  await expect(viewsButton(page, "Next reorganization", true)).toBeVisible();

  // And, opened again from the menu, People shows the view as left
  await reopenFromMenu(page, "Capacity", "People");
  await expect(viewsButton(page, "Next reorganization", true)).toBeVisible();
  await expect(count).not.toContainText(` on ${day}`);
  await clearView(page);
});

test("marks People's views changed on another day with none applied, until Today", async ({
  page,
}) => {
  // Given People on an earlier day, with no view applied
  await page.goto(`/people?day=${earlier}`);

  // Then the views are marked changed
  await expect(viewsButton(page, undefined, true)).toBeVisible();

  // When Today is chosen, they are not
  await page.getByRole("button", { name: "Today" }).click();
  await expect(viewsButton(page)).toBeVisible();
});

test("updates a view to the day shown", async ({ page }) => {
  // Given a view of People saved on an earlier day with Keep this day
  await page.goto(`/people?day=${earlier}&search=a`);
  await page.getByRole("button", { name: /^Views/u }).click();
  await page.getByRole("menuitem", { name: "Save view…" }).click();
  const dialog = page.getByRole("dialog", { name: "Save view" });
  await dialog.getByRole("checkbox", { name: "Keep this day" }).check();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Early search");
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(viewsButton(page, "Early search")).toBeVisible();

  // When People moves to today and the view is updated
  await page.getByRole("button", { name: "Today" }).click();
  await viewsButton(page, "Early search", true).click();
  await page.getByRole("menuitem", { name: "Update view" }).click();

  // Then the view is no longer marked changed, and names no day
  await expect(viewsButton(page, "Early search")).toBeVisible();
  await viewsButton(page, "Early search").click();
  await expect(
    page.getByRole("menuitem", { name: /^Early search/u }),
  ).not.toContainText(namedDay);

  // And, deleted, it leaves nothing for the next run
  await page.getByRole("menuitem", { name: "Delete view" }).click();
  await expect(page.getByText("Deleted the Early search view.")).toBeVisible();
});

test("marks Capacity's view changed once moved off its month, and reopens on the month shown", async ({
  page,
}) => {
  // Given Capacity on the view kept on a later month
  await page.goto("/capacity");
  const count = page.getByRole("status").filter({ hasText: "people" });
  const month = await chooseKept(page, /^Next quarter/u, namedMonth);
  await expect(count).toContainText(`${month}: `);
  await expect(viewsButton(page, "Next quarter")).toBeVisible();
  const keptDay = new URL(page.url()).searchParams.get("day");

  // When the grid moves on a quarter
  await page.getByRole("button", { name: "Next quarter", exact: true }).click();

  // Then the view is marked changed, the address names the month shown, and Update view is offered
  await expect(count).not.toContainText(`${month}: `);
  await expect(viewsButton(page, "Next quarter", true)).toBeVisible();
  const [moved] = namedMonth.exec((await count.textContent()) ?? "") ?? [""];
  await expect
    .poll(() => new URL(page.url()).searchParams.get("day"))
    .not.toBe(keptDay);
  await viewsButton(page, "Next quarter", true).click();
  await expect(
    page.getByRole("menuitem", { name: "Update view" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // And, opened again from the menu, Capacity shows the month moved to, still changed
  await reopenFromMenu(page, "People", "Capacity");
  await expect(count).toContainText(`${moved}: `);
  await expect(viewsButton(page, "Next quarter", true)).toBeVisible();

  // And Clear view goes back to the current month
  await clearView(page);
  await expect(page).not.toHaveURL(/day=/u);
  await expect(count).not.toContainText(`${moved}: `);
});

test("marks Capacity's views changed on another month with none applied, until Today", async ({
  page,
}) => {
  // Given Capacity on the current month, with no view applied
  await page.goto("/capacity");
  await expect(viewsButton(page)).toBeVisible();

  // When the grid moves on a quarter, the views are marked changed
  await page.getByRole("button", { name: "Next quarter", exact: true }).click();
  await expect(viewsButton(page, undefined, true)).toBeVisible();

  // And when Today is chosen, they are not
  await page.getByRole("button", { name: "Today" }).click();
  await expect(viewsButton(page)).toBeVisible();
});
