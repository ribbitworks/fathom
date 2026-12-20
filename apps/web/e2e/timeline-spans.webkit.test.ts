// SPDX-License-Identifier: Apache-2.0

// UI tests of every timeline at every zoom: its grid fills the lane it scrolls in, no wider than its
// days, and its strip of quarters covers the same days, so scrolled to either end the strip's end
// quarter is in view. A schedule ending long after the cycles shown is drawn, as its end line once
// widened the view past them.

import type { Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";
import { expect, test } from "./test-fixtures.ts";
import {
  ok,
  send,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const zooms = [
  "All",
  "Year",
  "6 months",
  "Quarter",
  "Month",
  "Week",
  "Days",
] as const;

const showTimeline = async (page: Page) => {
  await page
    .getByRole("radiogroup", { name: "What the page shows" })
    .getByText("Timeline", { exact: true })
    .click();
  const addAll = page.getByRole("button", { name: /^Add all/u });
  if (await addAll.isVisible()) await addAll.click();
};

const timelines: readonly {
  name: string;
  open: (page: Page) => Promise<void>;
}[] = [
  {
    name: "People",
    open: async (page) => {
      await page.goto("/people");
      await showTimeline(page);
    },
  },
  {
    name: "Activities",
    open: async (page) => {
      await page.goto("/activities");
      await showTimeline(page);
    },
  },
  ...(["releases", "cycles", "schedules"] as const).map((tab) => ({
    name: `Releases' ${tab}`,
    open: async (page: Page) => {
      await page.goto(`/releases?tab=${tab}`);
    },
  })),
];

// The view's width as it scrolls, the width its head draws, and the strip's quarters in view.
const measured = (page: Page) =>
  page.evaluate<{
    scrolls: number;
    drawn: number;
    inView: string[];
    quarters: string[];
  }>(`(() => {
    const view = document.querySelector("[class*=timelineScroll]");
    const head = view.querySelector("[class*=timelineHead]");
    const quarters = [...document.querySelectorAll("[role=toolbar][aria-label=Quarters] button")];
    return {
      scrolls: view.scrollWidth,
      drawn: Math.ceil(head.scrollWidth),
      quarters: quarters.map((quarter) => quarter.textContent),
      inView: quarters.filter((quarter) => quarter.hasAttribute("data-in-view")).map((quarter) => quarter.textContent),
    };
  })()`);

const scrollTo = (page: Page, end: "start" | "end") =>
  page.evaluate(`(() => {
    const view = document.querySelector("[class*=timelineScroll]");
    view.scrollLeft = ${end === "start" ? "0" : "view.scrollWidth"};
  })()`);

let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  // Given a schedule ending years after the cycles the timelines show
  await page.goto("/releases");
  noted = await unpublishedKeys(page);
  const { streams } = (await send(page, "GET", "/api/release-streams"))
    .body as { streams: { id: string; name: string }[] };
  const stream = streams.find(({ name }) => name === "Field Apps");
  if (stream === undefined) throw new Error("No schedule is named Field Apps");
  await ok(
    send(page, "PUT", `/api/release-streams/${stream.id}/ends-on`, {
      endsOn: "2035-09-30",
    }),
  );
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

for (const { name, open } of timelines) {
  test(`${name}'s timeline fills its lane, with the strip over the same days, at every zoom`, async ({
    page,
  }) => {
    await open(page);
    const zoom = page.getByRole("radiogroup", { name: "Zoom" });
    for (const level of zooms) {
      // When the timeline is zoomed
      await zoom.getByText(level, { exact: true }).click();
      await expect(page.locator("[class*=timelineHead]")).toBeVisible();

      // Then the view scrolls no further than its grid is drawn
      const { scrolls, drawn, quarters } = await measured(page);
      expect(scrolls, level).toBeLessThanOrEqual(drawn + 1);

      // And scrolled to either end, the strip's quarter at that end is in view
      for (const [end, quarter] of [
        ["start", quarters.at(0)],
        ["end", quarters.at(-1)],
      ] as const) {
        await scrollTo(page, end);
        await expect
          .poll(async () => (await measured(page)).inView, `${level} ${end}`)
          .toContain(quarter);
      }
    }
  });
}
