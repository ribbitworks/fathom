// SPDX-License-Identifier: Apache-2.0

// UI tests of the working days on Planning settings: no day ticked is refused under the days, with
// focus kept on them and nothing saved, Esc puts them back, and the days stay on one line.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

async function openDays(page: Page) {
  await page.goto("/planning-settings");
  await page
    .getByRole("button", { name: "Change Working days", exact: true })
    .click();
  const days = page.getByRole("toolbar", { name: "Working days" });
  await expect(days.getByRole("button", { name: "Monday" })).toBeFocused();
  return days;
}

test("refuses no working day under the days, keeping focus and saving nothing, and puts them back with Esc", async ({
  page,
}) => {
  // Given the Workforce Administrator with the working days open
  const days = await openDays(page);
  const changes = changesSent(page);

  // When every working day is unticked and Enter pressed
  for (const day of weekdays) {
    await days.getByRole("button", { name: day }).click();
  }
  await page.keyboard.press("Enter");

  // Then the reason shows under the days, which stay open with the focus
  await expect(page.getByText("Working day needed")).toBeVisible();
  const friday = days.getByRole("button", { name: "Friday" });
  await expect(friday).toBeFocused();
  await expect(friday).toHaveAccessibleDescription("Working day needed");
  expect(changes).toEqual([]);

  // And Esc puts the days back, with focus on the pencil
  await page.keyboard.press("Escape");
  await expect(page.getByText("Working day needed")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Change Working days", exact: true }),
  ).toBeFocused();
  expect(changes).toEqual([]);
});

test("keeps the days on one line in a narrow window", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  const days = await openDays(page);

  const boxes = await days.getByRole("button").all();
  const tops = await Promise.all(
    boxes.map(async (box) => (await box.boundingBox())?.y),
  );

  expect(tops).toHaveLength(7);
  expect(new Set(tops).size).toBe(1);
});

test("draws the whole focus ring of a day, inside the days' box", async ({
  page,
}) => {
  // Given the working days open
  const days = await openDays(page);

  // When the Right arrow moves focus to Tuesday
  await page.keyboard.press("ArrowRight");
  await expect(days.getByRole("button", { name: "Tuesday" })).toBeFocused();

  // Then the ring, its offset and width outside the day, is inside the box, which clips what it holds
  const room = await page.evaluate<{
    ring: number;
    above: number;
    below: number;
  }>(`(() => {
    const day = document.activeElement;
    const box = day.parentElement;
    const style = getComputedStyle(day);
    const inside = box.getBoundingClientRect();
    const drawn = day.getBoundingClientRect();
    return {
      ring: parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth),
      above: drawn.top - inside.top - box.clientTop,
      below: inside.bottom - box.clientTop - drawn.bottom,
    };
  })()`);
  expect(room.above).toBeGreaterThanOrEqual(room.ring);
  expect(room.below).toBeGreaterThanOrEqual(room.ring);
});
