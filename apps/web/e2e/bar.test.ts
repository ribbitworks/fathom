// SPDX-License-Identifier: Apache-2.0

// UI tests of the bar above a table and the panels under it: what stays in place, how tall the table
// is, where the Board's strip goes, which panel Esc closes, and when a heading's arrow shows.

import type { Locator } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openRowDetails } from "./test-details.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  reducedMotion: "reduce",
});

for (const width of [1280, 1440]) {
  for (const { page: path, label, details = true } of [
    { page: "/features", label: "Features" },
    { page: "/people", label: "People" },
    { page: "/releases", label: "Releases" },
    { page: "/capacity", label: "Capacity", details: false },
  ]) {
    test(`keeps the bar and the table in place on ${label} as panels open at ${String(width)} pixels`, async ({
      page,
    }) => {
      // Given the table, the window this wide
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const grid = page.getByRole("grid");
      const metrics = page.getByRole("button", {
        name: "Metrics",
        exact: true,
      });
      const row = grid.locator("tbody tr").first();
      await expect(row).toBeVisible();
      const places = async () => [
        (await grid.boundingBox())?.y,
        await metrics.boundingBox(),
      ];
      const before = await places();

      // When Metrics opens, Then neither moves
      await metrics.click();
      const panel = page.getByRole("region", { name: "Metrics" });
      await expect(panel).toBeVisible();
      expect(await places()).toEqual(before);

      // When a record's details open over it, where its rows have them, Then neither moves
      if (!details) return;
      await openRowDetails(row);
      await expect(
        page.getByRole("button", { name: "Close details" }),
      ).toBeVisible();
      expect(await places()).toEqual(before);
    });
  }
}

test("closes the panel clicked on its empty space with Esc, leaving the other", async ({
  page,
}) => {
  // Given a feature's details over Metrics
  await page.goto("/features");
  await page.getByRole("button", { name: "Metrics", exact: true }).click();
  const row = page.getByRole("grid").locator("tbody tr").first();
  await openRowDetails(row);
  const close = page.getByRole("button", { name: "Close details" });
  await expect(close).toBeVisible();
  const metrics = page.getByRole("region", { name: "Metrics" });

  // When Metrics is clicked near its bottom edge, and Esc pressed
  const box = await metrics.boundingBox();
  await metrics.click({
    position: { x: 8, y: (box?.height ?? 0) - 8 },
  });
  await page.keyboard.press("Escape");

  // Then Metrics closes, and the details stay
  await expect(metrics).toBeHidden();
  await expect(close).toBeVisible();
});

test("gives a long table the whole height under the bar, level with a panel's foot", async ({
  page,
}) => {
  // Given a table longer than a short window, with Metrics open beside it
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/people");
  await page.getByRole("button", { name: "Metrics", exact: true }).click();
  const panel = page.getByRole("region", { name: "Metrics" });
  await expect(panel).toBeVisible();

  // Then both end at the same place, within the window
  const foot = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return (box?.y ?? 0) + (box?.height ?? 0);
  };
  // The grid is as tall as its rows, so what scrolls it is measured.
  const frame = page.getByRole("grid").locator("xpath=../..");
  const panelFoot = await foot(panel);
  expect(panelFoot).toBeLessThan(700);
  expect(await foot(frame)).toBeCloseTo(panelFoot, 0);
});

test("moves the Board's strip under its buttons beside a panel, every button kept whole", async ({
  page,
}) => {
  // Given the Board in a window just wide enough for a panel beside it, its strip beside its buttons
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/features?mode=board");
  const controls = ["Columns: Months", "Card", "Today"].map((name) =>
    page.getByRole("button", { name, exact: true }),
  );
  const widths = () =>
    Promise.all(
      controls.map(async (control) => (await control.boundingBox())?.width),
    );
  const strip = page.getByRole("toolbar", { name: "Quarters" });
  const columns = page.getByRole("button", {
    name: "Columns: Months",
    exact: true,
  });
  await expect(strip).toBeVisible();
  await expect(columns).toBeVisible();
  const below = async () => {
    const [stripBox, columnsBox] = await Promise.all([
      strip.boundingBox(),
      columns.boundingBox(),
    ]);
    return (
      stripBox !== null &&
      columnsBox !== null &&
      stripBox.y >= columnsBox.y + columnsBox.height
    );
  };
  expect(await below()).toBe(false);
  const before = await widths();

  // When Metrics opens
  await page.getByRole("button", { name: "Metrics", exact: true }).click();
  await expect(page.getByRole("region", { name: "Metrics" })).toBeVisible();

  // Then the strip goes under the buttons, and every button keeps its width
  await expect.poll(below).toBe(true);
  expect(await widths()).toEqual(before);
});

test("shows a heading's arrow while it is pointed at or focused, moving nothing", async ({
  page,
}) => {
  // Given the pointer away from the headings
  await page.goto("/features");
  const heading = page.getByRole("button", { name: /^Status column/ });
  const arrow = heading.locator("svg");
  await expect(arrow).toBeHidden();
  const column = page.getByRole("columnheader", { name: /^Status/ });
  const before = await column.boundingBox();

  // When it is pointed at, Then the arrow shows
  await heading.hover();
  await expect(arrow).toBeVisible();
  expect(await column.boundingBox()).toEqual(before);

  // When the pointer leaves, Then it goes, and comes back with focus from the keyboard
  await page.getByRole("button", { name: "Metrics", exact: true }).hover();
  await expect(arrow).toBeHidden();
  await heading.focus();
  await page.keyboard.press("Shift");
  await expect(arrow).toBeVisible();
});
