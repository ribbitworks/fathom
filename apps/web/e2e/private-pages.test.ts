// SPDX-License-Identifier: Apache-2.0

// UI tests of New page under Mine: its refusals, with focus where they are, and a page made and
// typed in, its rows saved at once. Also removing a page's column and the page itself: each asks
// first, from the keyboard, with focus where it should be, then offers Undo.

import type { Locator, Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { openNewPage, removedOnceDone } from "./test-private-pages.ts";
import { nameCell } from "./test-details.ts";

test.use({ storageState: signedInAs("featureLead") });

const { undoAfter } = undoneAfterEach();

// Removes the page open, made through New page, once the test ends.
const removeOpenPage = (page: Page) => {
  removedOnceDone(
    undoAfter,
    new URL(page.url()).pathname.split("/").at(-1) ?? "",
  );
};

test("refuses a missing name, a column named twice and one called Key, then makes the page and saves its rows at once", async ({
  page,
}) => {
  // Given the Feature Lead's New page
  await page.goto("/help");
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("button", { name: "New page" })
    .click();
  const dialog = page.getByRole("dialog", { name: "New page" });
  const name = dialog.getByRole("textbox", { name: "Name", exact: true });

  // When Next is chosen with no name, it's refused under Name, with focus there
  await dialog.getByRole("button", { name: "Next" }).click();
  await expect(dialog.getByText("Name needed")).toBeVisible();
  await expect(name).toBeFocused();

  // And a second column named as the first is refused under it, with focus there
  const pageName = `Fictional reading list ${Date.now().toString(36)}`;
  await name.fill(pageName);
  await page.keyboard.press("Enter");
  const added = dialog.getByRole("textbox", { name: "New column name" });
  await expect(added).toBeFocused();
  await page.keyboard.type("name");
  await dialog.getByRole("button", { name: "Add page" }).click();
  await expect(dialog.getByText("Another column has that name.")).toBeVisible();
  const second = dialog.getByRole("textbox", { name: "Column name" }).nth(1);
  await expect(second).toBeFocused();

  // And one called Key, the name of the column of row keys, is refused the same way
  await second.fill("Key");
  await dialog.getByRole("button", { name: "Add page" }).click();
  await expect(dialog.getByText("Another column has that name.")).toBeVisible();
  await expect(second).toBeFocused();

  // Then a page with a name of its own is made and opened
  await second.fill("Author");
  await dialog.getByRole("button", { name: "Add page" }).click();
  const grid = page.getByRole("grid", { name: pageName });
  await expect(grid).toBeVisible();
  removeOpenPage(page);

  // And a row typed at once, in its empty row, which has focus, is saved at once, still there once
  // the page is read again
  await expect(
    grid.getByRole("row", { name: "New row" }).locator("td").first(),
  ).toBeFocused();
  await page.keyboard.type("Fictional title");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/rows"),
  );
  await page.keyboard.press("Enter");
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(grid.getByText("Fictional title")).toBeVisible();
});

test("makes a page with a Record column, Enter on Several records going to the next row", async ({
  page,
}) => {
  // Given the Feature Lead's New page, at its columns
  await page.goto("/help");
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("button", { name: "New page" })
    .click();
  const dialog = page.getByRole("dialog", { name: "New page" });
  const pageName = `Fictional mentoring ${Date.now().toString(36)}`;
  await dialog
    .getByRole("textbox", { name: "Name", exact: true })
    .fill(pageName);
  await page.keyboard.press("Enter");

  // When a column is made a Record linking to several features
  const added = dialog.getByRole("textbox", { name: "New column name" });
  await added.fill("Owns");
  await dialog.getByRole("combobox", { name: "Type" }).nth(1).click();
  await page.getByRole("option", { name: "Record", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Table" }).click();
  const several = dialog.getByRole("checkbox", { name: "Several records" });
  const features = page.getByRole("option", { name: "Features", exact: true });

  // Then the open list covers the checkbox under its box whole
  await expect(features).toBeVisible();
  const list = page
    .locator(".mantine-Select-dropdown")
    .filter({ has: features });
  const [listTop, boxTop] = await Promise.all(
    [list, several].map(async (part) => (await part.boundingBox())?.y ?? 0),
  );
  expect(boxTop).toBeGreaterThanOrEqual(listTop ?? Infinity);

  // When Features is chosen, with several records
  await features.click();
  await several.check();

  // Then the row's boxes sit level, at any width
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const tops = await Promise.all(
      [
        dialog.getByRole("textbox", { name: "Column name" }).nth(1),
        dialog.getByRole("combobox", { name: "Type" }).nth(1),
        dialog.getByRole("combobox", { name: "Table" }),
      ].map(async (box) => (await box.boundingBox())?.y),
    );
    expect(new Set(tops).size).toBe(1);
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // When Enter is pressed on Several records
  await several.press("Enter");

  // Then focus is in the next row, and Add page makes the page with the column
  await expect(added).toBeFocused();
  await dialog.getByRole("button", { name: "Add page" }).click();
  const grid = page.getByRole("grid", { name: pageName });
  await expect(grid.getByRole("columnheader", { name: "Owns" })).toBeVisible();
  removeOpenPage(page);
});

test("cuts a long page name short in the top bar before the account's, keeping its menu in reach", async ({
  page,
}) => {
  // Given a page with a long name, at 680 pixels, where the name doesn't fit
  await page.setViewportSize({ width: 680, height: 800 });
  // Overflows its room whatever letters the stamp has, within the 60-character page name limit.
  const name = `Fictional follow-ups for the spring planning round ${Date.now().toString(36)}`;
  await openNewPage(page, undoAfter, name, [{ name: "Name", type: "text" }]);
  await page.evaluate("document.fonts.ready");
  const bar = page.getByRole("banner");
  const shown = bar.getByText(name);
  // Whether a part's words are wider than its box, so cut short, or fit inside it.
  const overflows = (element: { scrollWidth: number; clientWidth: number }) =>
    element.scrollWidth > element.clientWidth;
  const cut = (text: Locator) => text.evaluate(overflows);

  // Then the bar is one line, and the page's name is cut short, not the account's
  await expect.poll(() => cut(shown)).toBe(true);
  expect(await cut(bar.getByText("Feature Lead", { exact: true }))).toBe(false);
  const fits = async () => !(await bar.evaluate(overflows));
  expect(await fits()).toBe(true);

  // And pointing at it shows its whole name in a tip
  await shown.hover();
  await expect(
    page.getByRole("tooltip").filter({ hasText: name }),
  ).toBeVisible();

  // And at 390 pixels the bar still fits, and the account's menu opens
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(fits).toBe(true);
  await bar.getByRole("button", { name: /^Account, / }).click();
  await expect(page.getByRole("menu")).toBeVisible();
});

for (const width of [560, 1000]) {
  test(`keeps a long page name's actions on one line beside it at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given a page with a long name, cut short in its heading
    await page.setViewportSize({ width, height: 800 });
    const name = `Fictional follow-ups for the spring planning round ${Date.now().toString(36)}`;
    await openNewPage(page, undoAfter, name, [{ name: "Name", type: "text" }]);
    await page.evaluate("document.fonts.ready");

    // Then Export and its ⋯ share one line
    const middle = async (label: string) => {
      const found = await page
        .getByRole("button", { name: label })
        .boundingBox();
      return found === null ? undefined : found.y + found.height / 2;
    };
    expect(await middle(`Actions for ${name}`)).toBe(await middle("Export"));
  });
}

// A page of the Feature Lead's own with a second column, opened, made through the API.
async function openTwoColumnPage(page: Page) {
  const name = `Fictional follow-ups ${Date.now().toString(36)}`;
  const { id } = await openNewPage(page, undoAfter, name, [
    { name: "Name", type: "text" },
    { name: "Notes", type: "text" },
  ]);
  return { name, id };
}

test("asks before removing a column, Esc keeping it, then Remove and Cmd+Z", async ({
  page,
}) => {
  // Given the Notes column's Remove column…
  await openTwoColumnPage(page);
  const heading = page.getByRole("button", { name: /^Notes column/u });
  const ask = async () => {
    await heading.click();
    await page.getByRole("menuitem", { name: "Remove column…" }).click();
    return page.getByRole("dialog", { name: "Remove the Notes column?" });
  };

  // When it asks, Cancel has focus, and Esc keeps the column, focus back on its heading
  const question = await ask();
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(heading).toBeFocused();

  // Then Tab then Enter takes Remove, and the column goes, a notification saying so
  await ask();
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(heading).toBeHidden();
  await expect(page.getByText("Removed the Notes column.")).toBeVisible();

  // And Cmd+Z or Ctrl+Z brings it back
  await page.keyboard.press("ControlOrMeta+z");
  await expect(heading).toBeVisible();
});

test("asks before removing the page from its ⋯, landing elsewhere, then Undo opens it again", async ({
  page,
}) => {
  // Given the page's ⋯, then Remove page…
  const { name, id: removedId } = await openTwoColumnPage(page);
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Remove page…" }).click();
  const question = page.getByRole("dialog", {
    name: `Remove the ${name} page?`,
  });
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();

  // When Remove is taken, the page is gone, and a notification offers Undo
  await question.getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => page.url()).not.toContain(removedId);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  const notice = page.getByRole("status").filter({
    hasText: `Removed the ${name} page.`,
  });

  // Then Undo opens it again
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("grid", { name })).toBeVisible();
});

test("refuses an emptied name in Rename page, with focus there, and Esc puts focus back on the ⋯", async ({
  page,
}) => {
  // Given Rename page… from the page's ⋯
  const { name } = await openTwoColumnPage(page);
  const menu = page.getByRole("button", { name: `Actions for ${name}` });
  await menu.click();
  await page.getByRole("menuitem", { name: "Rename page…" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename page" });
  const field = dialog.getByRole("textbox", { name: "Name" });
  await expect(field).toBeFocused();

  // When the name is emptied and Rename is chosen, it's refused under Name, with focus there
  await field.fill("");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("Name needed")).toBeVisible();
  await expect(field).toBeFocused();

  // Then Esc closes it, with focus back on the ⋯, and the page keeps its name
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
});

test("refuses an emptied name in a row's details, with focus there, and Remove row puts focus on the next row", async ({
  page,
}) => {
  // Given a page of two rows, the first's details open
  const { id } = await openNewPage(
    page,
    undoAfter,
    `Fictional follow-ups ${Date.now().toString(36)}`,
    [{ name: "Name", type: "text" }],
  );
  const grid = page.getByRole("grid");
  await grid
    .getByRole("row", { name: "New row" })
    .locator("td")
    .first()
    .click();
  for (const name of ["First fictional row", "Second fictional row"]) {
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith(`/${id}/rows`),
    );
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");
    expect((await saved).ok()).toBe(true);
  }
  await nameCell(page, "First fictional row").press("ControlOrMeta+Enter");
  const panel = page.getByRole("region", { name: "First fictional row" });
  await expect(
    panel.getByRole("heading", { name: "First fictional row" }),
  ).toBeFocused();

  // When its name is emptied, it's refused under Name, with focus there, and Esc keeps the name
  await panel.getByRole("button", { name: "Change Name" }).click();
  const name = panel.getByRole("textbox", { name: "Name" });
  await name.fill("");
  await page.keyboard.press("Enter");
  await expect(panel.getByText("Name needed")).toBeVisible();
  await expect(name).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    panel.getByRole("button", { name: "Change Name" }),
  ).toBeFocused();

  // Then Remove row in its menu closes its details, with focus on the next row
  await panel
    .getByRole("button", { name: "Actions for First fictional row" })
    .click();
  await page.getByRole("menuitem", { name: "Remove row" }).click();
  await expect(panel).toBeHidden();
  await expect(
    grid.locator("td").filter({ hasText: "Second fictional row" }),
  ).toBeFocused();
});
