// SPDX-License-Identifier: Apache-2.0

// UI tests of a page heading's tabs in a narrow window: the title and the actions keep one line, the
// title cut short beside them, and the tabs take a line of their own under both.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

interface HeadingLines {
  titleMiddle: number;
  actionMiddle: number;
  lineBottom: number;
  tabsTop: number;
  actionRight: number;
}

// Where the heading's title, its last action and its tabs are drawn.
async function headingLines(page: Page): Promise<HeadingLines> {
  const box = async (name: string, locator: ReturnType<Page["locator"]>) => {
    const found = await locator.boundingBox();
    if (found === null) throw new Error(`${name} isn't drawn`);
    return found;
  };
  const title = await box(
    "The title",
    page.getByRole("heading", { level: 1, name: "Projects" }),
  );
  const action = await box(
    "New proposal",
    page.getByRole("button", { name: "New proposal" }),
  );
  const tabs = await box(
    "The tabs",
    page.getByRole("tablist", { name: "Projects tables" }),
  );
  return {
    titleMiddle: title.y + title.height / 2,
    actionMiddle: action.y + action.height / 2,
    lineBottom: Math.max(title.y + title.height, action.y + action.height),
    tabsTop: tabs.y,
    actionRight: action.x + action.width,
  };
}

for (const width of [390, 768]) {
  test(`keeps the title and actions on one line with the tabs under them at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Projects' Proposals, whose heading has a title, three actions and tabs
    await page.setViewportSize({ width, height: 800 });

    // When the page opens
    await page.goto("/projects?tab=proposals");
    await expect(
      page.getByRole("tab", { name: "Proposals", selected: true }),
    ).toBeVisible();
    await page.evaluate("document.fonts.ready");

    // Then the title and New proposal share a line, in the window, with the tabs under them
    const lines = await headingLines(page);
    expect(Math.abs(lines.titleMiddle - lines.actionMiddle)).toBeLessThan(1);
    expect(lines.tabsTop).toBeGreaterThanOrEqual(lines.lineBottom);
    expect(lines.actionRight).toBeLessThanOrEqual(width);
  });
}
