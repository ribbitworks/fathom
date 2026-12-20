// SPDX-License-Identifier: Apache-2.0

// UI tests of how the Org chart's cards are drawn: a planned hire's box and its name's focus ring,
// the card left where a drafted move takes someone from, readable in light and dark, and a cut name
// given whole in a tip.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf } from "./test-contrast.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("fits a planned hire's box to its words, and rings its name as the app does once its details close", async ({
  page,
}) => {
  // Given a planned hire's card, named by its position and ID
  await page.goto("/org-chart");
  await page.getByRole("button", { name: "Show levels" }).click();
  await page.getByRole("menuitem", { name: "All levels" }).click();
  const named = /, TBD-\d+$/u;
  const card = page
    .locator("[data-planned]")
    .filter({ has: page.getByRole("link", { name: named }) })
    .first();
  const name = card.getByRole("link", { name: named });

  // Then its box is as wide as its words, and its ID keeps room for its slanted last digit
  // Widths before the chart's zoom, which would shrink a difference away.
  const widthOf = (element: { offsetWidth: number }) => element.offsetWidth;
  const box = card.locator("[class*='_alone_']");
  const words = await box.locator("[class*='_kindWords_']").evaluate(widthOf);
  expect((await box.evaluate(widthOf)) - words).toBeLessThan(16);
  await expect(name.locator("[class*='_madeId_']")).not.toHaveCSS(
    "padding-right",
    "0px",
  );

  // When its details are opened and closed from the keyboard
  await name.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Close details" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Then focus is back on its name, in the app's ring
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS("outline-style", "solid");
  await expect(name).toHaveCSS("outline-width", "2px");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`keeps the words readable on the card someone is moved from, in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/org-chart");
    await page.getByRole("button", { name: "Show levels" }).click();
    await page.getByRole("menuitem", { name: "All levels" }).click();
    const copy = page.locator("[class*='_liveCopy_']").first();
    await expect(copy).toHaveCSS("opacity", "1");
    const position = copy.getByText(/Engineer|Manager|SDET/u).first();
    expect(await contrastOf(position, "color")).toBeGreaterThanOrEqual(4.5);
  });
}

test("shows a cut card name whole in a tip", async ({ page }) => {
  // Given the Org chart, with a planned hire whose position is cut short beside its ID
  await page.goto("/org-chart");
  const cut = page.getByRole("link", { name: "Software Engineer, REQ-2047" });
  await expect(cut).toBeVisible();

  // When the pointer rests on its name
  await cut.hover();

  // Then a tip gives the whole name
  await expect(
    page.getByRole("tooltip", { name: "Software Engineer, REQ-2047" }),
  ).toBeVisible();
});
