// SPDX-License-Identifier: Apache-2.0

// UI tests of a page heading's tabs at each width: beside the title on a wide window, and where they
// may not fit there, the title and the actions keep one line, the title cut short beside them, with
// the tabs, and Table and Timeline after them, on one line of their own under both, coming back
// beside the title as the window widens.

import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

interface HeadingLines {
  titleMiddle: number;
  actionMiddle: number;
  lineBottom: number;
  tabsTop: number;
  tabsMiddle: number;
  tabsHeight: number;
  tabHeight: number;
  actionRight: number;
  titleCut: boolean;
}

const box = async (name: string, locator: Locator) => {
  const found = await locator.boundingBox();
  if (found === null) throw new Error(`${name} isn't drawn`);
  return found;
};

// Where the heading's title, its last action and its tabs are drawn.
async function headingLines(page: Page): Promise<HeadingLines> {
  const titleLocator = page.getByRole("heading", {
    level: 1,
    name: "Projects",
  });
  const title = await box("The title", titleLocator);
  // The title sits in the heading's start, beside its actions.
  const heading = titleLocator.locator("xpath=../..");
  const action = await box(
    "The last action",
    heading.getByRole("button").last(),
  );
  const tabs = await box(
    "The tabs",
    page.getByRole("tablist", { name: "Projects tables" }),
  );
  const tab = await box(
    "A tab",
    page.getByRole("tab", { name: "Proposals", exact: true }),
  );
  return {
    titleMiddle: title.y + title.height / 2,
    actionMiddle: action.y + action.height / 2,
    lineBottom: Math.max(title.y + title.height, action.y + action.height),
    tabsTop: tabs.y,
    tabsMiddle: tabs.y + tabs.height / 2,
    tabsHeight: tabs.height,
    tabHeight: tab.height,
    actionRight: action.x + action.width,
    titleCut: await titleLocator.evaluate(
      (element: { scrollWidth: number; clientWidth: number }) =>
        element.scrollWidth > element.clientWidth,
    ),
  };
}

const tabNames = { proposals: "Proposals", projects: "Projects" } as const;

const wide = 1400;

const chooseTab = async (page: Page, name: string) => {
  await page.getByRole("tab", { name, exact: true }).click();
  await expect(
    page.getByRole("tab", { name, exact: true, selected: true }),
  ).toBeVisible();
};

async function openAt(page: Page, width: number, path: string, tab: string) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);
  await expect(
    page.getByRole("tab", { name: tab, exact: true, selected: true }),
  ).toBeVisible();
  await page.evaluate("document.fonts.ready");
}

const openTab = (page: Page, width: number, tab: keyof typeof tabNames) =>
  // eslint-disable-next-line security/detect-object-injection
  openAt(page, width, `/projects?tab=${tab}`, tabNames[tab]);

test("keeps the title and actions on one line with the tabs under them at 768 pixels", async ({
  page,
}) => {
  // Given Projects' Proposals, whose heading has a title, three actions and tabs
  // When the page opens
  await openTab(page, 768, "proposals");

  // Then the title and New proposal share a line, in the window, with the tabs under them
  const lines = await headingLines(page);
  expect(Math.abs(lines.titleMiddle - lines.actionMiddle)).toBeLessThan(1);
  expect(lines.tabsTop).toBeGreaterThanOrEqual(lines.lineBottom);
  expect(lines.actionRight).toBeLessThanOrEqual(768);
});

test("keeps the whole title, wrapping the actions beside it, with the tabs under them at 390 pixels", async ({
  page,
}) => {
  // Given Projects' Proposals, whose heading has a title, three actions and tabs
  // When the page opens on a phone's width
  await openTab(page, 390, "proposals");

  // Then the title is whole, the actions in the window, and the tabs under both
  const lines = await headingLines(page);
  expect(lines.titleCut).toBe(false);
  expect(lines.tabsTop).toBeGreaterThanOrEqual(lines.lineBottom);
  expect(lines.actionRight).toBeLessThanOrEqual(390);
});

// Where the tabs and the switch after them are drawn, on Projects' tab.
async function tabsAndSwitch(page: Page) {
  const tabs = await box(
    "The tabs",
    page.getByRole("tablist", { name: "Projects tables" }),
  );
  const shown = page.getByRole("radiogroup", { name: "What the page shows" });
  const drawn =
    (await shown.count()) === 0 ? null : await box("The switch", shown);
  return { tabs, drawn };
}

for (const width of [wide, 1000]) {
  test(`draws Table and Timeline after the last tab, with the tabs in place on a tab without them, at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Projects' Projects tab, whose table has a timeline
    await openTab(page, width, "projects");
    await expect(
      page.getByRole("button", { name: "New project" }),
    ).toBeVisible();
    const onProjects = await tabsAndSwitch(page);

    // When Customers, whose table has none, is chosen
    await chooseTab(page, "Customers");
    const onCustomers = await tabsAndSwitch(page);

    // Then the switch sits after the last tab, on its line, and the tabs don't move without it
    const { tabs, drawn } = onProjects;
    if (drawn === null) throw new Error("The switch isn't drawn on Projects");
    expect(drawn.x).toBeGreaterThan(tabs.x + tabs.width);
    expect(
      Math.abs(drawn.y + drawn.height / 2 - (tabs.y + tabs.height / 2)),
    ).toBeLessThan(4);
    expect(onCustomers.drawn).toBeNull();
    expect(onCustomers.tabs.x).toBe(tabs.x);
    expect(onCustomers.tabs.y).toBe(tabs.y);
  });
}

for (const tab of ["proposals", "projects"] as const) {
  for (const width of [790, 850, 1060]) {
    test(`never wraps the ${tab} tabs or cuts the title beside them at ${String(width)} pixels`, async ({
      page,
    }) => {
      // Given Projects' tab, with the sidebar open
      // When the page opens
      await openTab(page, width, tab);

      // Then the tabs are one line, beside the whole title and the actions or under both
      const lines = await headingLines(page);
      expect(lines.tabsHeight).toBeLessThan(lines.tabHeight * 2);
      expect(lines.titleCut).toBe(false);
      expect(Math.abs(lines.titleMiddle - lines.actionMiddle)).toBeLessThan(1);
      expect(lines.actionRight).toBeLessThanOrEqual(width);
      const beside = Math.abs(lines.tabsMiddle - lines.titleMiddle) < 1;
      expect(beside || lines.tabsTop >= lines.lineBottom).toBe(true);
    });
  }
}

const tabsBeside = async (page: Page) => {
  const lines = await headingLines(page);
  return Math.abs(lines.tabsMiddle - lines.titleMiddle) < 1;
};

test(`keeps the tabs beside the title at ${String(wide)} pixels`, async ({
  page,
}) => {
  // Given Projects' Proposals, with the sidebar open
  // When the page opens on a wide window
  await openTab(page, wide, "proposals");

  // Then the tabs sit on the title's line
  expect(await tabsBeside(page)).toBe(true);
});

test("brings the tabs back beside the title as the window widens again", async ({
  page,
}) => {
  // Given Projects' Proposals on a window narrowed until the tabs take a line of their own
  await openTab(page, wide, "proposals");
  await page.setViewportSize({ width: 768, height: 800 });
  await expect.poll(() => tabsBeside(page)).toBe(false);

  // When the window widens back
  await page.setViewportSize({ width: wide, height: 800 });

  // Then the tabs go back beside the title
  await expect.poll(() => tabsBeside(page)).toBe(true);
});

const panelTop = async (page: Page) =>
  (await box("The tab", page.getByRole("tabpanel"))).y;

for (const width of [1200, 560, 390]) {
  test(`keeps Table and Timeline's room on a tab without them at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Customers, whose table has no timeline
    await openAt(page, width, "/projects?tab=customers", "Customers");
    await expect(page.getByRole("button", { name: "Export" })).toBeVisible();
    const onCustomers = await panelTop(page);

    // When Projects is chosen
    await chooseTab(page, "Projects");
    await expect(
      page.getByRole("radiogroup", { name: "What the page shows" }),
    ).toBeVisible();

    // Then the table starts where it did
    expect(await panelTop(page)).toBe(onCustomers);
  });
}

test("keeps the heading in place on every tab where one tab's actions need the tabs' line", async ({
  page,
}) => {
  // Given Projects' Projects tab, at a width where a tab's actions leave no room beside the tabs
  await openTab(page, 1000, "projects");
  // Its buttons show once the plan has loaded.
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  const top = await panelTop(page);

  // When Proposals is chosen, and then Projects again
  await chooseTab(page, "Proposals");
  const onProposals = await panelTop(page);
  await chooseTab(page, "Projects");

  // Then the tab's content starts at the same place each time
  expect(onProposals).toBe(top);
  expect(await panelTop(page)).toBe(top);
});

test("keeps Releases' heading in place from a tab with no actions to one with New schedule", async ({
  page,
}) => {
  // Given Releases' Cycles, with no actions of its own, at a width where Schedules' New schedule
  // leaves no room beside the tabs
  await openAt(page, 800, "/releases?tab=cycles", "Cycles");
  const top = await panelTop(page);

  // When Schedules is chosen, and then Cycles again
  await chooseTab(page, "Schedules");
  await expect(
    page.getByRole("button", { name: "New schedule" }),
  ).toBeVisible();
  const onSchedules = await panelTop(page);
  await chooseTab(page, "Cycles");

  // Then the tab's content starts at the same place each time
  expect(onSchedules).toBe(top);
  expect(await panelTop(page)).toBe(top);
});

test("never announces or reaches by Tab the actions measured out of sight", async ({
  page,
}) => {
  // Given Releases' Schedules, whose heading also measures New release out of sight
  await openAt(page, wide, "/releases?tab=schedules", "Schedules");
  const newSchedule = page.getByRole("button", { name: "New schedule" });
  await newSchedule.focus();

  // When Tab is pressed from the heading's last action
  await page.keyboard.press("Tab");

  // Then focus lands on something shown, and only the shown button is announced
  await expect(page.locator(":focus")).toBeVisible();
  await expect(newSchedule).toHaveCount(1);
  await expect(page.getByRole("button", { name: "New release" })).toHaveCount(
    0,
  );
});

test.describe("with actions wrapping onto two lines", () => {
  test.use({ storageState: signedInAs("engineeringOperationsManager") });

  test("keeps the title level with the actions' first line", async ({
    page,
  }) => {
    // Given People on a phone, where its actions take two lines
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/people");
    const title = page.getByRole("heading", { level: 1, name: "People" });
    await expect(title).toBeVisible();
    await page.evaluate("document.fonts.ready");
    const middle = async (found: Locator) => {
      const { y, height } = await box("A part of the heading", found);
      return Math.round(y + height / 2);
    };

    // Then the actions wrap, and the title's middle is the first line's
    const exported = await middle(page.getByRole("button", { name: "Export" }));
    expect(
      await middle(page.getByRole("button", { name: "New person" })),
    ).toBeGreaterThan(exported);
    expect(await middle(title)).toBe(exported);
  });
});
