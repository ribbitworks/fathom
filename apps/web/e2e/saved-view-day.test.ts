// SPDX-License-Identifier: Apache-2.0

// UI tests of a saved view keeping the day People shows: saved with Keep this day, it names the day
// beside it and opens on that day from today.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const earlier = "2026-01-15";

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
