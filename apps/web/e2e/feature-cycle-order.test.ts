// SPDX-License-Identifier: Apache-2.0

// UI tests of the order of a feature's Start cycle and Target cycle on Features: a target before
// the start is refused under the row until Esc or another cell puts it back, and Start cycle offers
// only its target's schedule's cycles up to the target, in the table and in the feature's
// details, where a start filled in from the target says so.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

const rowOf = (page: Page, name: string) =>
  page.getByRole("row").filter({ hasText: name }).first();

const cellOf = (page: Page, name: string, key: string) =>
  rowOf(page, name).locator(`[id^="cell-"][id$="-${key}"]`);

const refused = "Target cycle is before the Start cycle";

// Moves Offline Sync's Target cycle to the cycle before its start, which is refused, giving the
// cell and the cycle it named before.
async function refuseTarget(page: Page) {
  const target = cellOf(page, "Offline Sync", "targetCycle");
  const start = await cellOf(page, "Offline Sync", "startCycle").innerText();
  const targeted = await target.innerText();
  await target.click();
  await page.keyboard.press("Enter");
  const offered = await page.getByRole("option").allInnerTexts();
  const before = String(offered[offered.indexOf(start) - 1]);
  await page.getByRole("option", { name: before, exact: true }).click();
  return { target, targeted };
}

test("refuses a Target cycle before the Start cycle under the row, saving nothing", async ({
  page,
}) => {
  // Given Offline Sync, seeded to start the cycle before the one it targets
  await page.goto("/features");
  const changes = changesSent(page);

  // When its Target cycle is moved to the cycle before its start
  const { target, targeted } = await refuseTarget(page);

  // Then the refusal is under the row, and nothing is sent to be saved
  await expect(rowOf(page, "Offline Sync")).toContainText(refused);
  expect(changes).toEqual([]);

  // And Esc puts the Target cycle back, and the refusal goes
  await page.keyboard.press("Escape");
  await expect(target).toHaveText(targeted);
  await expect(rowOf(page, "Offline Sync")).not.toContainText(refused);
});

test("clears a refused Target cycle once another cell is chosen", async ({
  page,
}) => {
  // Given Offline Sync's Target cycle refused, as before its start
  await page.goto("/features");
  const { target, targeted } = await refuseTarget(page);
  await expect(rowOf(page, "Offline Sync")).toContainText(refused);

  // When another cell is chosen
  await cellOf(page, "Report Builder", "name").click();

  // Then the Target cycle is back, and the refusal has gone
  await expect(target).toHaveText(targeted);
  await expect(rowOf(page, "Offline Sync")).not.toContainText(refused);
});

test("offers a Start cycle only from the Target cycle's schedule, up to the Target cycle", async ({
  page,
}) => {
  // Given Report Builder, which targets a Platform cycle
  await page.goto("/features");
  const changes = changesSent(page);
  const targeted = await cellOf(
    page,
    "Report Builder",
    "targetCycle",
  ).innerText();

  // When its Start cycle is opened in the table
  await cellOf(page, "Report Builder", "startCycle").click();
  await page.keyboard.press("Enter");

  // Then the last cycle offered is its target, and every one is Platform's
  const cycles = (await page.getByRole("option").allInnerTexts()).slice(1);
  expect(cycles.at(-1)).toBe(targeted);
  expect(cycles.every((cycle) => cycle.startsWith("Platform: "))).toBe(true);
  await page.keyboard.press("Escape");

  // And its details offer the same
  await rowOf(page, "Report Builder").hover();
  await page
    .getByRole("button", { name: "Show details of Report Builder" })
    .click();
  const details = page.getByRole("region", { name: "Report Builder" });
  await details.getByRole("button", { name: "Change Start cycle" }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  expect((await page.getByRole("option").allInnerTexts()).slice(1).at(-1)).toBe(
    targeted,
  );
  expect(changes).toEqual([]);
});

test("sorts Start cycle by the cycle each row shows, filled-in starts included", async ({
  page,
}) => {
  // Given Features, where most starts are filled in from the target
  await page.goto("/features");

  // When Start cycle is sorted in list order
  await page.getByRole("button", { name: "Start cycle column" }).click();
  await page.getByRole("menuitem", { name: "List order", exact: true }).click();
  await expect(page).toHaveURL(/startCycle/u);

  // Then the cycles shown run in order, Platform's before Field Apps', each by date
  const shown = (
    await page.locator('[id^="cell-"][id$="-startCycle"]').allInnerTexts()
  ).flatMap(
    (text) => /(?:Platform|Field Apps): (?:FA)?\d\d\.\d+/u.exec(text) ?? [],
  );
  const schedules = ["Platform", "Field Apps"];
  const place = (cycle: string) => {
    const [schedule = "", name = ""] = cycle.split(": ");
    return { schedule: schedules.indexOf(schedule), name };
  };
  expect(new Set(shown.map((cycle) => place(cycle).schedule))).toEqual(
    new Set([0, 1]),
  );
  expect(shown).toEqual(
    shown.toSorted((one, other) => {
      const [first, second] = [place(one), place(other)];
      return (
        first.schedule - second.schedule ||
        first.name.localeCompare(second.name)
      );
    }),
  );
});

test("says a filled-in Start cycle comes from the Target cycle, in its tip, its details and a draft's Live line", async ({
  page,
}) => {
  // Given Scheduler API, whose start is filled in from the cycle it targets
  await page.goto("/features");
  const targeted = await cellOf(
    page,
    "Scheduler API",
    "targetCycle",
  ).innerText();
  const source = `Target cycle: ${targeted}`;

  // When the filled-in cycle is pointed at, its tip says so
  const start = cellOf(page, "Scheduler API", "startCycle");
  await start.getByText(targeted, { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText(source);

  // And so do its details
  await rowOf(page, "Scheduler API").hover();
  await page
    .getByRole("button", { name: "Show details of Scheduler API" })
    .click();
  const details = page.getByRole("region", { name: "Scheduler API" });
  const row = details
    .getByRole("term")
    .filter({ hasText: /^Start cycle$/ })
    .locator("xpath=following-sibling::dd[1]");
  await expect(row).toHaveText(source);

  // And when a start is chosen, its Live line says what it replaces
  await details.getByRole("button", { name: "Change Start cycle" }).click();
  const chosen = page.getByRole("option").filter({ hasText: ": " }).first();
  const earlier = await chosen.innerText();
  expect(earlier).not.toBe(targeted);
  await chosen.click();
  await expect(row).toContainText(earlier);
  await expect(row).toContainText(source);
});
