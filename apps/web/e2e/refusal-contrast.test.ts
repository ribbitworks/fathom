// SPDX-License-Identifier: Apache-2.0

// UI tests of how well a refusal reads: its red words stand out from what is behind them by at least
// WCAG's 4.5 to 1 for text, and the red outline of the value refused by at least 3 to 1, in light
// mode and in dark; and a table's refusal stays one line under its row.

import type { Locator, Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf, markMeasured } from "./test-contrast.ts";
import { expect, test } from "./test-fixtures.ts";

const textContrast = 4.5;
const outlineContrast = 3;

// The height of one line of an element's text.
const lineHeightOf = async (element: Locator) => {
  await markMeasured(element);
  return Number.parseFloat(
    await element.page().evaluate<string>(`(() => {
      const node = document.querySelector("[data-measured]");
      node.removeAttribute("data-measured");
      return getComputedStyle(node).lineHeight;
    })()`),
  );
};

// Whether an element's text is wider than its own box, so runs on past it.
const runsPast = async (element: Locator) => {
  await markMeasured(element);
  return element.page().evaluate<boolean>(`(() => {
    const node = document.querySelector("[data-measured]");
    node.removeAttribute("data-measured");
    return node.scrollWidth > node.clientWidth;
  })()`);
};

// The theme's red for refusals, as the page computes it.
const errorRed = (page: Page) =>
  page.evaluate<string>(`(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--mantine-color-error)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  })()`);

const neededByRefused = async (page: Page) => {
  await page.goto("/features");
  const cell = page.locator('[role=grid] tbody td[id$="-neededBy"]').first();
  await cell.click();
  await page.keyboard.press("Enter");
  const editor = page.getByRole("textbox", { name: "Needed by" });
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("203013");
  await page.keyboard.press("Enter");
  const reason = page.getByText("Type a month for Needed by, such as 2027-03");
  await expect(reason).toBeVisible();
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  return { reason, editor };
};

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test.describe("a table's refusal", () => {
      test.use({ storageState: signedInAs("productManager") });

      test("reads clearly, words and outline", async ({ page }) => {
        // Given the Product Manager on Features
        // When a Needed by that is no month is saved
        const { reason, editor } = await neededByRefused(page);

        // Then its reason under the row, and the outline of the value refused, are the refusal red
        const red = await errorRed(page);
        await expect(reason).toHaveCSS("color", red);
        await expect(editor).toHaveCSS("border-top-color", red);

        // And each stands out
        expect(await contrastOf(reason, "color")).toBeGreaterThanOrEqual(
          textContrast,
        );
        expect(
          await contrastOf(editor, "border-top-color"),
        ).toBeGreaterThanOrEqual(outlineContrast);
        await page.keyboard.press("Escape");
      });
    });

    test.describe("a dialog's refusal", () => {
      test.use({ storageState: signedInAs("engineeringDirector") });

      test("reads clearly under its field", async ({ page }) => {
        // Given the Engineering Director on Lists, with the New list dialog open
        await page.goto("/lists");
        await page.getByRole("button", { name: "New list" }).click();
        const dialog = page.getByRole("dialog", { name: "New list" });

        // When the list is created with no name
        await dialog.getByRole("button", { name: "Create list" }).click();

        // Then the reason under Name stands out
        const reason = dialog.getByText("Name needed");
        await expect(reason).toBeVisible();
        expect(await contrastOf(reason, "color")).toBeGreaterThanOrEqual(
          textContrast,
        );
      });
    });
  });
}

test.describe("a table's refusal in a narrow window", () => {
  test.use({
    storageState: signedInAs("productManager"),
    viewport: { width: 760, height: 900 },
  });

  test("wraps its reason within the narrower first column, the row taller by its lines", async ({
    page,
  }) => {
    // Given the Product Manager on Features, in a narrow window
    // When the first row's Needed by is saved as no month
    const { reason } = await neededByRefused(page);
    const rows = page.locator("[role=grid] tbody tr");
    const [refused, unrefused, words] = await Promise.all([
      rows.nth(0).boundingBox(),
      rows.nth(1).boundingBox(),
      reason.boundingBox(),
    ]);

    // Then the reason stays within its cell, wrapping onto more than one line
    expect(await runsPast(reason)).toBe(false);
    expect(words?.height ?? 0).toBeGreaterThan(await lineHeightOf(reason));
    // And the row is taller than a row with no refusal by the reason's lines alone
    expect(
      (refused?.height ?? 0) - (unrefused?.height ?? 0),
    ).toBeLessThanOrEqual((words?.height ?? 0) + 1);
    await page.keyboard.press("Escape");
  });
});
