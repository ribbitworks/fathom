// SPDX-License-Identifier: Apache-2.0

// Takes the new-user presentation's screenshots from the seeded application, one for each page a
// slide shows, into docs/presentation/screens/.

import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";

const screens = join(import.meta.dirname, "../../../docs/presentation/screens");

// A table that shows drafts is set to Live only, since new users see the approved plan, not the
// drafts an approver is shown beside it.
const pages = [
  { name: "people", path: "/people", heading: "People", liveOnly: true },
  {
    name: "org-chart",
    path: "/org-chart",
    heading: "Org chart",
    liveOnly: true,
  },
  { name: "projects", path: "/projects", heading: "Projects", liveOnly: true },
  { name: "features", path: "/features", heading: "Features", liveOnly: true },
  { name: "releases", path: "/releases", heading: "Releases", liveOnly: true },
  { name: "capacity", path: "/capacity", heading: "Capacity", liveOnly: true },
  { name: "drafts", path: "/drafts", heading: "Drafts", liveOnly: false },
  {
    name: "change-history",
    path: "/changes",
    heading: "Change history",
    liveOnly: false,
  },
] as const;

test.use({ storageState: signedInAs("engineeringDirector") });

for (const { name, path, heading, liveOnly } of pages) {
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
    if (name === "org-chart") {
      // The whole chart fits too small for its cards to be read on a slide, and finding someone shows
      // the cards around theirs at full size.
      await page
        .getByRole("combobox", { name: "Search people and teams" })
        .fill("Lorenza Thiel");
      await page.getByRole("option", { name: /^Lorenza Thiel/u }).click();
      await expect(page.locator("[data-found]")).toBeInViewport();
      await page.evaluate("document.activeElement.blur()");
      await page.waitForTimeout(1000);
    }
    // The development server's label names this copy and its branch, which no installed Fathom shows.
    await page.evaluate(
      `[...document.querySelectorAll(".mantine-Badge-root")]
        .find((badge) => badge.textContent.startsWith("Clone "))
        ?.remove()`,
    );
    await page.screenshot({ path: join(screens, `${name}.png`) });
  });
}
