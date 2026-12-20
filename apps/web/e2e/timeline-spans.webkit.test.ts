// SPDX-License-Identifier: Apache-2.0

// UI tests of every timeline at every zoom: it scrolls no further than its grid is drawn, and its
// strip of quarters covers the same days, with a schedule ending after the cycles laid out.

import type { Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { ok, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

undoneAfterEach();

const zooms = [
  "All",
  "Year",
  "6 months",
  "Quarter",
  "Month",
  "Week",
  "Days",
] as const;

// Switches a table's page to its timeline, adding every row where it has none yet.
const showTimeline = async (page: Page) => {
  await page
    .getByRole("radiogroup", { name: "What the page shows" })
    .getByText("Timeline", { exact: true })
    .click();
  const addAll = page.getByRole("button", { name: /^Add all/u });
  const head = page.locator("[class*=timelineHead]");
  await expect(addAll.or(head)).toBeVisible();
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

// How far past its drawn grid the view scrolls, and the strip's quarters, all and those in view.
const measured = (page: Page) =>
  page.evaluate<{
    past: number;
    inView: string[];
    quarters: string[];
  }>(`(() => {
    const view = document.querySelector("[class*=timelineScroll]");
    const head = view.querySelector("[class*=timelineHead]");
    const quarters = [...document.querySelectorAll("[role=toolbar][aria-label=Quarters] button")];
    return {
      past: view.scrollWidth - head.scrollWidth,
      quarters: quarters.map((quarter) => quarter.textContent),
      inView: quarters.filter((quarter) => quarter.hasAttribute("data-in-view")).map((quarter) => quarter.textContent),
    };
  })()`);

const scrollTo = (page: Page, end: "start" | "end") =>
  page.evaluate(`(() => {
    const view = document.querySelector("[class*=timelineScroll]");
    view.scrollLeft = ${end === "start" ? "0" : "view.scrollWidth"};
  })()`);

test.beforeEach(async ({ page }) => {
  // Given a schedule ending two years after its cycles are laid out to
  await page.goto("/releases");
  const { streams } = (await send(page, "GET", "/api/release-streams"))
    .body as { streams: { id: string; name: string; cyclesUntil: string }[] };
  const stream = streams.find(({ name }) => name === "Field Apps");
  if (stream === undefined) throw new Error("No schedule is named Field Apps");
  const endsOn = `${String(Number(stream.cyclesUntil.slice(0, 4)) + 2)}-09-30`;
  await ok(
    send(page, "PUT", `/api/release-streams/${stream.id}/ends-on`, {
      endsOn,
    }),
  );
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
      await expect(
        zoom.getByRole("radio", { name: level, exact: true }),
      ).toBeChecked();

      // Then the view scrolls no further than its grid is drawn, give or take the pixel a width
      // drawn at a fraction of one rounds to
      await expect
        .poll(async () => (await measured(page)).past, level)
        .toBeLessThanOrEqual(1);

      // And scrolled to either end, the strip's quarter at that end is in view
      const { quarters } = await measured(page);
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
