// SPDX-License-Identifier: Apache-2.0

// UI tests of the shared timeline: its row labels drawn at the size of the table's text, and release
// names kept clear of their spans at a large text size.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("draws a timeline's row names at the table's text size", async ({
  page,
}) => {
  // Given the Engineering Director on Releases' Schedules tab, its timeline above the table
  await page.goto("/releases");
  await page.getByRole("tab", { name: "Schedules" }).click();
  const name = page
    .getByRole("listitem")
    .getByRole("button", { name: "Platform", exact: true });
  await expect(name).toBeVisible();
  await expect(
    page
      .getByRole("grid", { name: "Schedules" })
      .getByRole("gridcell")
      .filter({ hasText: /^Field Apps$/ }),
  ).toBeVisible();

  // Then a row's name, which opens its schedule, is the size of the table's text
  // The UI tests compile without the browser's types, so the cell's size is read by an expression.
  const tableSize = String(
    await page.evaluate(
      `getComputedStyle([...document.querySelectorAll('[role=grid][aria-label=Schedules] [role=gridcell]')].find((cell) => cell.textContent.trim() === "Field Apps")).fontSize`,
    ),
  );
  await expect(name).toHaveCSS("font-size", tableSize);
});

test("keeps release names clear of their spans at a large text size", async ({
  page,
}) => {
  // Given the Engineering Director on Releases, their browser's text at 24 pixels
  await page.goto("/releases");
  await page.addStyleTag({ content: "html { font-size: 24px; }" });
  await expect(page.getByRole("tab", { name: "Releases" })).toBeVisible();
  await page.locator("[class*=timelineReleaseLabel]").first().waitFor();

  // Then each release's name ends above the span of its colour along its bar's foot
  // The UI tests compile without the browser's types, so the boxes are read by an expression.
  const overlaps = await page.evaluate<{
    labels: number;
    touching: number;
  }>(`(() => {
    const labels = [...document.querySelectorAll("[class*=timelineReleaseLabel]")];
    return {
      labels: labels.length,
      touching: labels.filter((label) => {
        const bar = label.parentElement.getBoundingClientRect();
        const span = parseFloat(getComputedStyle(label.parentElement).getPropertyValue("--release-span"));
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getBoundingClientRect().bottom > bar.bottom - span;
      }).length,
    };
  })()`);
  expect(overlaps.touching).toBe(0);
  expect(overlaps.labels).toBeGreaterThan(0);
});

test("puts focus in the table when the details of a cycle it doesn't show are closed", async ({
  page,
}) => {
  // Given the Engineering Director on Releases' Schedules tab, and the timeline's last cycle, which
  // the Cycles tab's table leaves out
  await page.goto("/releases?tab=schedules");
  const cycle = page
    .locator("[data-timeline-mark]")
    .filter({ hasText: /P\d+\.\d+/ })
    .last();
  await cycle.focus();

  // When its details are opened and closed with the keyboard
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Close details" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Then focus is in the Cycles table
  await expect(
    page.getByRole("grid").locator("[role=gridcell]:focus"),
  ).toHaveCount(1);
});
