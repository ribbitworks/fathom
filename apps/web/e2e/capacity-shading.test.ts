// SPDX-License-Identifier: Apache-2.0

// UI tests of Capacity's months that don't apply: plain grey in light and dark, frozen or not, with
// their words dimmed but readable.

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
