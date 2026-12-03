// SPDX-License-Identifier: Apache-2.0

// UI tests of a page heading's tabs at each width: beside the title on a wide window, and where they
// may not fit there, the title and the actions keep one line, the title cut short beside them, with
// the tabs on one line of their own under both, coming back beside the title as the window widens.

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

async function openTab(page: Page, width: number, tab: keyof typeof tabNames) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/projects?tab=${tab}`);
  await expect(
    page.getByRole("tab", {
      // eslint-disable-next-line security/detect-object-injection
      name: tabNames[tab],
      exact: true,
      selected: true,
    }),
  ).toBeVisible();
  await page.evaluate("document.fonts.ready");
}

for (const width of [390, 768]) {
  test(`keeps the title and actions on one line with the tabs under them at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Projects' Proposals, whose heading has a title, three actions and tabs
    // When the page opens
    await openTab(page, width, "proposals");

    // Then the title and New proposal share a line, in the window, with the tabs under them
    const lines = await headingLines(page);
    expect(Math.abs(lines.titleMiddle - lines.actionMiddle)).toBeLessThan(1);
    expect(lines.tabsTop).toBeGreaterThanOrEqual(lines.lineBottom);
    expect(lines.actionRight).toBeLessThanOrEqual(width);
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

const wide = 1400;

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

test("keeps the heading in place on every tab where one tab's actions need the tabs' line", async ({
  page,
}) => {
  // Given Projects' Projects tab, at a width where Proposals' actions leave no room beside the tabs
  await openTab(page, 1000, "projects");
  // Its buttons show once the plan has loaded.
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  const panelTop = async () =>
    (await box("The tab", page.getByRole("tabpanel"))).y;
  const top = await panelTop();

  // When Proposals is chosen, and then Projects again
  await page.getByRole("tab", { name: "Proposals", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Proposals", exact: true, selected: true }),
  ).toBeVisible();
  const onProposals = await panelTop();
  await page.getByRole("tab", { name: "Projects", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Projects", exact: true, selected: true }),
  ).toBeVisible();

  // Then the tab's content starts at the same place each time
  expect(onProposals).toBe(top);
  expect(await panelTop()).toBe(top);
});
