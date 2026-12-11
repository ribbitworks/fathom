// SPDX-License-Identifier: Apache-2.0

// UI tests of a saved view keeping the day People shows: saved with Keep this day, it names the day
// beside it and opens on that day from today, and chosen from the keyboard, it keeps focus on the
// Views button.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const earlier = "2026-01-15";
// A day as People's count and the Views menu name it, such as Jan 15, 2026.
const namedDay = /[A-Z][a-z]{2} \d{1,2}, \d{4}/u;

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
