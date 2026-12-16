// SPDX-License-Identifier: Apache-2.0

// UI tests of a table's timeline of dates on People: a person put on it from their row's menu, said
// with Undo, shown on the Timeline, taken off from their bar's menu, put back with the keyboard's
// undo, every person shown added at once, and today's line crossing their bars.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("puts a person on People's timeline from their row, takes them off, and puts them back", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People's table
  await page.goto("/people");
  const grid = page.getByRole("grid", { name: "People" });
  await expect(grid).toBeVisible();
  const rowMenu = grid.getByRole("button", { name: /^Actions for / }).first();
  const name = String(await rowMenu.getAttribute("aria-label")).replace(
    "Actions for ",
    "",
  );

  // When they add the first person to the timeline from their row's menu
  await rowMenu.click();
  await page.getByRole("menuitem", { name: "Add to timeline" }).click();

  // Then a notification says so, with Undo, since the table doesn't change
  const added = page
    .getByRole("status")
    .filter({ hasText: `Added ${name} to the timeline.` });
  await expect(added).toBeVisible();
  await expect(added.getByRole("button", { name: "Undo" })).toBeVisible();

  // And their row's menu no longer offers it
  await rowMenu.click();
  await expect(
    page.getByRole("menuitem", { name: "Show details" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Add to timeline" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  // When they switch to the Timeline
  await page
    .getByRole("radiogroup", { name: "What the page shows" })
    .getByText("Timeline", { exact: true })
    .click();

  // Then the table gives way to the timeline, with the person's row on it
  await expect(grid).toBeHidden();
  const bar = page.getByRole("button", { name: `Actions for ${name}` });
  await expect(bar).toBeVisible();

  // When they take the person off from their bar's menu
  await bar.click();
  await page.getByRole("menuitem", { name: "Remove from timeline" }).click();

  // Then the timeline is empty, offering to add every person shown
  await expect(page.getByText("No people on the timeline yet")).toBeVisible();
  const addAll = page.getByRole("button", { name: /^Add all \d+ people$/ });
  await expect(addAll).toBeVisible();

  // When they undo with the keyboard
  await page.keyboard.press("ControlOrMeta+z");

  // Then the person is back
  await expect(bar).toBeVisible();

  // And after a reload, People still shows its timeline with the person on it
  await page.reload();
  await expect(bar).toBeVisible();
  await expect(grid).toBeHidden();
});

test("adds every person People shows to the timeline from the Views menu", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People's empty timeline, searching for a few people
  await page.goto("/people?mode=timeline&search=an");
  await expect(page.getByText("No people on the timeline yet")).toBeVisible();

  // When they add all from the Views menu
  await page.getByRole("button", { name: /^Views/ }).click();
  await page.getByRole("menuitem", { name: "Add all" }).click();

  // Then each person shown has a row, and the empty line is gone
  await expect(page.getByText("No people on the timeline yet")).toBeHidden();
  await expect(
    page.getByRole("button", { name: /^Actions for / }).first(),
  ).toBeVisible();
});

test("draws today's line over a person's bar and under their dates' names", async ({
  page,
}) => {
  // Given People's timeline with someone whose dates lie on both sides of today
  await page.goto("/people?mode=timeline&search=Adrien Denis");
  await page.getByRole("button", { name: "Add 1 person" }).click();
  const lane = page.getByRole("list", { name: "Adrien Denis", exact: true });
  await expect(lane.getByText("Next change", { exact: true })).toBeVisible();

  // Then, where today's line meets the bar, the line is in front, and a name moved there is in front
  // of the line
  const inFront = await page.evaluate<string[]>(`(() => {
    const lane = document.querySelector('ul[aria-label="Adrien Denis"]');
    const line = document.querySelector('[class*="timelineBody"] > [class*="timelineToday"]');
    line.style.pointerEvents = "auto";
    const x = line.getBoundingClientRect().left + 1;
    const at = (element) => {
      const { top, height } = element.getBoundingClientRect();
      const front = document.elementFromPoint(x, top + height / 2);
      return front === line ? "line" : front.textContent;
    };
    const bar = lane.querySelector('[class*="span"]');
    const name = [...lane.children].find((part) => part.textContent === "Next change");
    const over = at(bar);
    name.style.left = x - lane.getBoundingClientRect().left - 10 + "px";
    return [over, at(name)];
  })()`);
  expect(inFront).toEqual(["line", "Next change"]);
});
