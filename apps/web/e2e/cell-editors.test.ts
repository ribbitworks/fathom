// SPDX-License-Identifier: Apache-2.0

// UI tests of a table cell's editor starting from what the cell holds: a new date typed over a whole
// one, a refused name's outline drawn whole, and focus in a filled note's panel opened with Enter.
// Each is closed without saving.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

// The ID of a record's first cell in a column, found by the end of its ID, that holds something.
const firstFilled = async (page: Page, key: string): Promise<string> =>
  (await page
    .locator(`[id^="cell-"][id$="-${key}"]:not([id^="cell-new-"])`)
    .filter({ hasText: /\S/u })
    .first()
    .getAttribute("id")) as string;

test.describe("as the Workforce Administrator", () => {
  test.use({ storageState: signedInAs("engineeringOperationsManager") });

  test("takes a new date typed over the whole one a Start cell holds", async ({
    page,
  }) => {
    // Given a person's Start cell, opened with Enter
    await page.goto("/people");
    await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
    const id = await firstFilled(page, "startDate");
    await page.locator(`#${id}`).press("Enter");

    // When a new date is typed
    await page.keyboard.type("20200102");

    // Then the editor holds it
    await expect(page.locator(`#${id}-editor`)).toHaveValue("2020-01-02");
    await page.keyboard.press("Escape");
  });

  test("draws a refused name's outline whole, its sides included", async ({
    page,
  }) => {
    // Given a person's Name cell, opened with Enter
    await page.goto("/people");
    await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
    const id = await firstFilled(page, "preferredName");
    await page.locator(`#${id}`).press("Enter");

    // When it is emptied and saved
    const editor = page.locator(`#${id}-editor`);
    await editor.fill("");
    await editor.press("Enter");
    await expect(editor).toHaveAttribute("aria-invalid", "true");

    // Then a point on each side of its outline is the editor's, not cut away by the cell
    const sidesShown = await page.evaluate<boolean[]>(`(() => {
      const field = document.getElementById(${JSON.stringify(`${id}-editor`)});
      const edge = field.getBoundingClientRect();
      const middle = edge.top + edge.height / 2;
      return [edge.left + 0.5, edge.right - 0.5].map(
        (across) => document.elementFromPoint(across, middle) === field,
      );
    })()`);
    expect(sidesShown).toEqual([true, true]);
    await editor.press("Escape");
  });

  test("takes a new date typed at the end of a whole one in New person's Start", async ({
    page,
  }) => {
    // Given New person, with a whole Start typed
    await page.goto("/people");
    await page.getByRole("button", { name: "New person" }).click();
    const start = page
      .getByRole("region", { name: "New person" })
      .getByRole("textbox", { name: /^Start/ });
    await start.fill("2027-01-04");

    // When another date is typed at its end
    await start.press("End");
    await start.pressSequentially("20270531");

    // Then the box holds the new date
    await expect(start).toHaveValue("2027-05-31");
  });
});

test.describe("as the Product Manager", () => {
  test.use({ storageState: signedInAs("productManager") });

  test("puts focus on a filled note's title when Enter opens it to read", async ({
    page,
  }) => {
    // Given a feature's filled Notes cell
    await page.goto("/features");
    await expect(page.getByRole("grid", { name: "Features" })).toBeVisible();
    const id = await firstFilled(page, "note");

    // When Enter opens it
    await page.locator(`#${id}`).press("Enter");

    // Then its title in the panel has focus
    await expect(page.locator(`#${id}-editor-title`)).toBeFocused();
  });
});
