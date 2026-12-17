// SPDX-License-Identifier: Apache-2.0

// UI tests of a table's timeline, on People and Features: rows put on it, taken off and put back,
// what is drawn over what, its dimmed Live lane, and the tips of a feature's cycles and release.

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

test("draws today's line over a person's bar, under their dates' names and diamonds", async ({
  page,
}) => {
  // Given People's timeline with someone whose dates lie on both sides of today
  await page.goto("/people?mode=timeline&search=Adrien Denis");
  await page.getByRole("button", { name: "Add 1 person" }).click();
  const lane = page.getByRole("list", { name: "Adrien Denis", exact: true });
  await expect(lane.getByText("Next change", { exact: true })).toBeVisible();

  // When a name and a diamond are moved onto today's line, then the name onto the row's label and
  // the axis
  const inFront = await page.evaluate<Record<string, string>>(`(() => {
    const part = (name, from = document) => from.querySelector('[class*="' + name + '"]');
    const lane = document.querySelector('ul[aria-label="Adrien Denis"]');
    const line = document.querySelector('[class*="timelineBody"] > [class*="timelineToday"]');
    const span = part("span", lane);
    const diamond = part("diamond", lane);
    const name = [...lane.children].find((one) => one.textContent === "Next change");
    const label = part("timelineLabel", lane.closest('[class*="timelineRow"]'));
    const head = part("timelineHead");
    const named = { line, span, diamond, name, label, head };
    line.style.pointerEvents = "auto";
    const front = (x, y) => {
      const top = document.elementFromPoint(x, y);
      return Object.keys(named).find((key) => named[key].contains(top));
    };
    const middle = (element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    const moveTo = (element, { x, y }) => {
      const now = middle(element);
      element.style.translate = (x - now.x) + "px " + (y - now.y) + "px";
      const found = front(x, y);
      element.style.translate = "";
      return found;
    };
    const x = middle(line).x;
    return {
      bar: front(x, middle(span).y),
      diamond: moveTo(diamond, { x, y: middle(diamond).y }),
      name: moveTo(name, { x, y: middle(name).y }),
      label: moveTo(name, middle(label)),
      axis: moveTo(name, middle(head)),
    };
  })()`);

  // Then the line is in front of the bar alone, and the label and the axis in front of the name
  expect(inFront).toEqual({
    bar: "line",
    diamond: "diamond",
    name: "name",
    label: "label",
    axis: "head",
  });
});

test("dims a date as it is live in colour, not by fading its lane", async ({
  page,
}) => {
  // Given Features' timeline with a feature whose drafted Needed by shows beside its live one
  await page.goto("/features?mode=timeline&search=Mobile Approvals");
  await page.getByRole("button", { name: "Add 1 feature" }).click();
  const lane = page.getByRole("list", {
    name: "Mobile Approvals",
    exact: true,
  });
  const live = page.getByRole("list", {
    name: "Mobile Approvals as it is live",
  });
  await expect(live).toHaveCSS("opacity", "1");

  // Then its live name and diamond are each in a colour of their own
  const colour = async (list: typeof lane, part: string, property: string) => {
    const shown = list.locator(`[class*="${part}"]`).first();
    await expect(shown).toBeVisible();
    return page.evaluate<string>(
      `getComputedStyle(document.querySelector('ul[aria-label="${String(
        await list.getAttribute("aria-label"),
      )}"] [class*="${part}"]'))["${property}"]`,
    );
  };
  for (const [part, property] of [
    ["name", "color"],
    ["diamond", "backgroundColor"],
  ] as const) {
    expect(await colour(live, part, property)).not.toBe(
      await colour(lane, part, property),
    );
  }
});

test("draws Live's dot over a band at the timeline's start", async ({
  page,
}) => {
  // Given a Live lane whose first cycle starts on the timeline's first day
  await page.clock.setFixedTime(new Date("2027-01-15T12:00:00Z"));
  await page.goto("/features?mode=timeline&search=Mobile Approvals");
  await page.getByRole("button", { name: "Add 1 feature" }).click();
  const dot = page
    .getByRole("list", { name: "Mobile Approvals as it is live" })
    .locator('[data-tip="Live"]');

  // Then pointing at the dot reaches it, not the band it sits on
  await dot.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Live");
});

test("names a feature's cycles and release by their tips, from the pointer and the keyboard", async ({
  page,
}) => {
  // Given Features' timeline with a feature whose start and target cycles follow each other
  await page.goto("/features?mode=timeline&show=live&search=Offline Sync");
  await page.getByRole("button", { name: "Add 1 feature" }).click();
  const lane = page.getByRole("list", { name: "Offline Sync", exact: true });
  const mark = (column: string) =>
    lane.locator("[data-timeline-mark]").filter({ hasText: `${column}: ` });
  const tip = page.getByRole("tooltip");
  const cycleTip =
    /^(?:Start|Target) cycle: Platform: \S+, \w+ \d+.* to \w+ \d+, \d{4}$/;

  // When the pointer is on its start cycle's band, under the line the band is behind
  await mark("Start cycle").hover();

  // Then the tip gives the cycle and its days
  await expect(tip).toHaveText(cycleTip);

  // When the keyboard goes on to the target cycle, then the release
  await mark("Start cycle").focus();
  await page.keyboard.press("ArrowRight");
  await expect(mark("Target cycle")).toBeFocused();
  await expect(tip).toHaveText(cycleTip);
  await page.keyboard.press("ArrowRight");

  // Then the release's tip gives its name and the day it ships
  await expect(mark("Release")).toBeFocused();
  await expect(tip).toHaveText(/^Release: Platform: .+, ships\s.+$/);
});
