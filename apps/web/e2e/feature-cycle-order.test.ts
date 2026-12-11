// SPDX-License-Identifier: Apache-2.0

// UI tests of the order of a feature's Start cycle and Target cycle on Features: a target before
// the start is refused under the row until Esc or another cell puts it back, and Start cycle offers
// only its target's schedule's cycles up to the target, in the table and in the feature's details.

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

test("refuses a Target cycle before the Start cycle under the row, saving nothing", async ({
  page,
}) => {
  // Given Offline Sync, seeded to start the cycle before the one it targets
  await page.goto("/features");
  const changes = changesSent(page);
  const target = cellOf(page, "Offline Sync", "targetCycle");
  const start = await cellOf(page, "Offline Sync", "startCycle").innerText();
  const targeted = await target.innerText();

  // When its Target cycle is moved to the cycle before its start
  await target.click();
  await page.keyboard.press("Enter");
  const offered = await page.getByRole("option").allInnerTexts();
  const before = String(offered[offered.indexOf(start) - 1]);
  await page.getByRole("option", { name: before, exact: true }).click();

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
  const target = cellOf(page, "Offline Sync", "targetCycle");
  const start = await cellOf(page, "Offline Sync", "startCycle").innerText();
  const targeted = await target.innerText();
  await target.click();
  await page.keyboard.press("Enter");
  const offered = await page.getByRole("option").allInnerTexts();
  const before = String(offered[offered.indexOf(start) - 1]);
  await page.getByRole("option", { name: before, exact: true }).click();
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
  ).filter((cycle) => cycle.includes(": "));
  const schedules = ["Platform", "Field Apps"];
  const place = (cycle: string) => {
    const [schedule = "", name = ""] = cycle.split(": ");
    return { schedule: schedules.indexOf(schedule), name };
  };
  expect(shown.length).toBeGreaterThan(2);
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
