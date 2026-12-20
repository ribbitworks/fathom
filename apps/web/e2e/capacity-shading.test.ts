// SPDX-License-Identifier: Apache-2.0

// UI tests of Capacity's months that don't apply: plain grey in light and dark, frozen or not, with
// their words dimmed but readable, only the line a draft changes in semibold, and a Live row's
// shaded as its own row's are.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf } from "./test-contrast.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The grey in each theme, and as a frozen cell paints it, a gradient on top of its other tints.
const greys = [
  {
    colorScheme: "light",
    grey: "rgb(230, 234, 238)",
    frozen: /^linear-gradient\(rgb\(230, 234, 238\)/u,
  },
  {
    colorScheme: "dark",
    grey: "rgb(40, 52, 62)",
    frozen: /^linear-gradient\(rgb\(40, 52, 62\)/u,
  },
] as const;

for (const { colorScheme, grey, frozen } of greys) {
  test(`draws a month outside a work's span plain grey, its words dimmed but readable, in ${colorScheme}`, async ({
    page,
  }) => {
    // Given work with people in months inside and outside its span
    await page.emulateMedia({ colorScheme });
    await page.goto("/capacity?mode=features");
    const months = page.getByRole("gridcell").filter({ hasText: "%" });
    const outside = months.and(page.locator("[data-shaded]")).first();
    const inside = months.and(page.locator(":not([data-shaded])")).first();

    // Then only the month outside is grey, with no pattern
    await expect(outside).toHaveCSS("background-color", grey);
    await expect(outside).toHaveCSS("background-image", "none");
    await expect(inside).not.toHaveCSS("background-color", grey);

    // And its words are fainter than the other's, yet readable
    const share = /^\d+%$/u;
    const dimmed = await contrastOf(outside.getByText(share).first(), "color");
    const plain = await contrastOf(inside.getByText(share).first(), "color");
    expect(dimmed).toBeGreaterThanOrEqual(4.5);
    expect(dimmed).toBeLessThan(plain);
  });

  test(`keeps a frozen month outside a work's span grey, in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/capacity?mode=features&frozen=2");

    await expect(
      page.locator("td[data-shaded][class*='_frozen_']").first(),
    ).toHaveCSS("background-image", frozen);
  });
}

test("sets only the line a draft changes in a month in semibold", async ({
  page,
}) => {
  // Given a month of a feature whose people include one a waiting draft changes
  await page.goto("/capacity?mode=features&search=Usage%20Alerts");
  const cell = page
    .getByRole("gridcell")
    .filter({ hasText: /Yara Habel, changed/u })
    .first();
  const share = (line: string | RegExp) =>
    cell
      .locator("[data-tip]")
      .filter({ hasText: line })
      .getByText(/^\d+%$/u)
      .first();

  // Then that line's share is semibold, and another's isn't
  await expect(share("Yara Habel")).toHaveCSS("font-weight", "600");
  await expect(share("Elias Nilsson")).toHaveCSS("font-weight", "400");
});

test("shades the Live row's months outside the work's live span, as its own row's", async ({
  page,
}) => {
  // Given a drafted feature, its Live row under it, with months outside its span
  await page.goto("/capacity?mode=features&search=Usage%20Alerts");
  await expect(
    page.locator("tr[class*='recordLiveRow']").first(),
  ).toBeVisible();

  // Then each month shaded in its row is shaded in the Live row under it, where the live span agrees
  const { shaded, unshaded } = await page.evaluate<{
    shaded: number;
    unshaded: number;
  }>(`(() => {
    const live = document.querySelector("tr[class*='recordLiveRow']");
    const row = live.previousElementSibling;
    const shaded = [...row.children].filter((cell) => cell.hasAttribute("data-shaded"));
    return {
      shaded: shaded.length,
      unshaded: shaded.filter((cell) => !live.children[cell.cellIndex].hasAttribute("data-shaded")).length,
    };
  })()`);
  expect(shaded).toBeGreaterThan(0);
  expect(unshaded).toBe(0);
});
