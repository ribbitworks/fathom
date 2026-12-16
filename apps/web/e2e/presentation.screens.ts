// SPDX-License-Identifier: Apache-2.0

// Takes the new-user presentation's screenshots from the seeded application, one for each page a
// slide shows, into docs/presentation/screens/.

import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";

const screens = join(import.meta.dirname, "../../../docs/presentation/screens");

// Each page is taken once what it shows, a seeded record, is drawn.
// A table that shows drafts is set to Live only, since new users see the approved plan, not the
// drafts an approver is shown beside it.
const pages = [
  {
    name: "people",
    path: "/people",
    heading: "People",
    shows: "Adrien Denis",
    liveOnly: true,
  },
  {
    name: "org-chart",
    path: "/org-chart",
    heading: "Org chart",
    shows: "Lorenza Thiel",
    liveOnly: true,
  },
  {
    name: "projects",
    path: "/projects",
    heading: "Projects",
    shows: "Crane Control",
    liveOnly: true,
  },
  {
    name: "features",
    path: "/features",
    heading: "Features",
    shows: "Offline Sync",
    liveOnly: true,
  },
  {
    name: "releases",
    path: "/releases",
    heading: "Releases",
    shows: "Harbor 3",
    liveOnly: true,
  },
  {
    name: "capacity",
    path: "/capacity",
    heading: "Capacity",
    shows: "Adrien Denis",
    liveOnly: true,
  },
  {
    name: "drafts",
    path: "/drafts",
    heading: "Drafts",
    shows: "Viktoria Holmberg",
    liveOnly: false,
  },
  {
    name: "change-history",
    path: "/changes",
    heading: "Change history",
    shows: "Viktoria Holmberg",
    liveOnly: false,
  },
] as const;

test.use({ storageState: signedInAs("engineeringDirector") });

for (const { name, path, heading, shows, liveOnly } of pages) {
  test(`takes ${name}`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
    if (liveOnly) {
      await page
        .getByRole("button", { name: /^Draft: Drafts & Live/u })
        .click();
      await page.getByRole("menuitem", { name: "Live only" }).click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();
      // Escape gives focus back to the menu's button, whose ring no one reading the slides is using.
      await page.evaluate("document.activeElement.blur()");
      await expect(
        page.getByRole("button", { name: /^Draft: Live only/u }),
      ).toBeVisible();
    }
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(shows).first()).toBeVisible();
    if (name === "org-chart") {
      // The whole chart fits too small for its cards to be read on a slide, and finding someone shows
      // the cards around theirs at full size.
      await page
        .getByRole("combobox", { name: "Search people and teams" })
        .fill(shows);
      await page.getByRole("option", { name: shows }).click();
      const found = page.locator("[data-found]");
      await expect(found).toBeInViewport();
      await page.evaluate("document.activeElement.blur()");
      await expect(async () => {
        const before = await found.boundingBox();
        await page.waitForTimeout(200);
        expect(await found.boundingBox()).toEqual(before);
      }).toPass();
    }
    // The development server's label names this copy and its branch, which no installed Fathom shows.
    await page.evaluate(
      `[...document.querySelectorAll(".mantine-Badge-root")]
        .find((badge) => badge.textContent.startsWith("Clone "))
        ?.remove()`,
    );
    await expect(page.getByText(/^Clone \d/u)).toHaveCount(0);
    // A row under the pointer shows its buttons, as if someone were using it.
    await page.mouse.move(0, 0);
    await page.screenshot({ path: join(screens, `${name}.png`) });
  });
}
