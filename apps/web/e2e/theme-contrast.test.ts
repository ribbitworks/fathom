// SPDX-License-Identifier: Apache-2.0

// UI tests of how well the theme's controls stand out, in light mode and in dark: focus outlines and
// fields' and boxes' edges at WCAG's 3 to 1, and the words on filled red buttons, in empty fields and
// on cycles' blocks at 4.5 to 1; a refused field keeps its red edge; and a drafted row with its
// details open is one shade.

import type { Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf, themeColour } from "./test-contrast.ts";
import { expect, test } from "./test-fixtures.ts";

const textContrast = 4.5;
const outlineContrast = 3;

test.use({ storageState: signedInAs("productManager") });

const newColumnDialog = async (page: Page) => {
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  return page.getByRole("dialog", { name: "New column", exact: true });
};

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test("a button's focus outline stands out from the page", async ({
      page,
    }) => {
      // Given the Product Manager on Features
      await page.goto("/features");

      // When a button takes focus from the keyboard
      await page.getByPlaceholder("Search").first().click();
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      await expect(focused).toHaveRole("button");

      // Then an outline is drawn round it, and stands out from what is behind it
      await expect(focused).toHaveCSS("outline-style", "solid");
      expect(await contrastOf(focused, "outline-color")).toBeGreaterThanOrEqual(
        outlineContrast,
      );
    });

    test("a switch's focus outline stands out from the page", async ({
      page,
    }) => {
      // Given the Product Manager on Features
      await page.goto("/features");

      // When the page's switch takes focus from the keyboard
      await page.getByPlaceholder("Search").first().click();
      await page.keyboard.press("Shift+Tab");
      await page.getByRole("radio", { name: "Board" }).focus();
      const label = page.locator("input:focus + label");

      // Then an outline is drawn round its choice, and stands out
      await expect(label).toHaveCSS("outline-style", "solid");
      expect(await contrastOf(label, "outline-color")).toBeGreaterThanOrEqual(
        outlineContrast,
      );
    });

    test("a filled red button's words read clearly", async ({ page }) => {
      // Given the Product Manager's New column dialog, with a name typed
      const dialog = await newColumnDialog(page);
      await dialog
        .getByRole("textbox", { name: "Name", exact: true })
        .fill("Fictional Tier");

      // When Cancel asks before discarding it
      await dialog.getByRole("button", { name: "Cancel" }).click();
      const discard = page
        .getByRole("dialog", { name: "Discard the new column?" })
        .getByRole("button", { name: "Discard" });

      // Then Discard's white words stand out from its red
      expect(await contrastOf(discard, "color")).toBeGreaterThanOrEqual(
        textContrast,
      );
    });

    test("an empty field's words read clearly", async ({ page }) => {
      // Given the Product Manager on Features
      await page.goto("/features");

      // Then the empty search field's words stand out
      expect(
        await contrastOf(
          page.getByPlaceholder("Search").first(),
          "placeholder",
        ),
      ).toBeGreaterThanOrEqual(textContrast);
    });

    test("a field refused without focus keeps its red edge", async ({
      page,
    }) => {
      // Given the Product Manager's New column dialog
      const dialog = await newColumnDialog(page);
      const name = dialog.getByRole("textbox", { name: "Name", exact: true });

      // When the column is added with no name, and focus moves on
      await dialog.getByRole("button", { name: "Add column" }).click();
      await expect(dialog.getByText("Name needed")).toBeVisible();
      await name.blur();

      // Then the name's edge stays the refusal red
      await expect(name).toHaveCSS(
        "border-top-color",
        await themeColour(page, "var(--mantine-color-error)"),
      );
    });

    test("a cycle's name reads clearly on its block", async ({ page }) => {
      // Given the Product Manager on Releases' Cycles, a year at a time
      await page.goto("/releases?tab=cycles");
      await page.getByText("Year", { exact: true }).click();

      // Then each cycle's name still to come stands out from its block
      const names = page.locator(
        "[class*=timelineCycle]:not([class*=timelineCyclePast]) [class*=timelineCycleName]",
      );
      await expect(names.first()).toBeVisible();
      for (const name of await names.all()) {
        expect(await contrastOf(name, "color")).toBeGreaterThanOrEqual(
          textContrast,
        );
      }
    });

    test("a drafted row with its details open is one shade", async ({
      page,
    }) => {
      // Given the Product Manager on Releases
      await page.goto("/releases");
      const row = page.locator("[role=grid] tbody tr[class*=draftRow]").first();

      // When a drafted release's details are opened
      await row.locator("[data-names-details]").first().click();
      await expect(row).toHaveAttribute("aria-current", "true");

      // Then the row lays its draft's tint over the selected grey, as its frozen first cell does
      await expect(row).toHaveCSS(
        "background-color",
        await themeColour(page, "var(--mantine-color-default-hover)"),
      );
      await expect(row).toHaveCSS("background-image", /gradient/u);
    });
  });
}

test.describe("in dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("a field's outline stands out from the page", async ({ page }) => {
    // Given the Product Manager on Features
    await page.goto("/features");

    // Then the search field's outline stands out
    expect(
      await contrastOf(
        page.getByPlaceholder("Search").first(),
        "border-top-color",
      ),
    ).toBeGreaterThanOrEqual(outlineContrast);
  });

  test("an unticked box's edge stands out, in a table and in a form", async ({
    page,
  }) => {
    // Given the Product Manager on People
    await page.goto("/people");

    // Then an unticked Has reports box is drawn with an edge that stands out, not the browser's
    const box = page
      .locator("[role=grid] td[id$='-isManager'] input[type=checkbox]")
      .and(page.locator(":not(:checked)"))
      .first();
    await expect(box).toHaveCSS("appearance", "none");
    expect(await contrastOf(box, "border-top-color")).toBeGreaterThanOrEqual(
      outlineContrast,
    );

    // And so is a form's unticked box
    const dialog = await newColumnDialog(page);
    expect(
      await contrastOf(
        dialog.getByRole("checkbox", { name: "Required" }),
        "border-top-color",
      ),
    ).toBeGreaterThanOrEqual(outlineContrast);
  });
});
