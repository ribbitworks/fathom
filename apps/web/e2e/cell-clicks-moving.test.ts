// SPDX-License-Identifier: Apache-2.0

// UI tests of clicks in a table as it changes under them: rows moving down as an edit saves, between a
// press and its release or between two clicks, act on the record pressed, as do two with the page
// changing between; words dragged across are only selected; and a note open from a cell is left, asking
// first, before another record's details show.

import type { Locator, Page } from "@playwright/test";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { clickTwice, nameCell } from "./test-details.ts";

test.use({
  storageState: signedInAs("productManager"),
  reducedMotion: "reduce",
  viewport: { width: 1440, height: 1200 },
});

undoneAfterEach();

// Past a name's wait for a second click.
const late = 350;

const edited = "Report Builder";
const lower = "Site Diary";

test.beforeEach(async ({ page }) => {
  await page.goto("/features");
  await expect(nameCell(page, lower)).toBeVisible();
});

const rowOf = (page: Page, name: string) =>
  page.getByRole("row").filter({ has: nameCell(page, name) });

const details = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

const closeDetails = (page: Page) =>
  page.getByRole("button", { name: "Close details" });

const topOf = async (cell: Locator) => (await cell.boundingBox())?.y ?? 0;

// Types in a cell above, left unsaved, so the next press saves it and a live row comes in under it.
async function typeAbove(page: Page) {
  await clickTwice(page, rowOf(page, edited).locator('[id$="-description"]'));
  await page.keyboard.press("End");
  await page.keyboard.type(" fictional");
}

test("shows the details of the name clicked, though the press saves an edit that moves its row", async ({
  page,
}) => {
  await typeAbove(page);
  const name = nameCell(page, lower);
  const before = await topOf(name);

  await name.click();

  await expect(details(page, lower)).toBeVisible();
  // The edit's row moves once it is saved, which may come after the details show.
  await expect.poll(() => topOf(name)).toBeGreaterThan(before);
});

for (const [when, wait] of [
  ["at once", 0],
  ["late", late],
] as const) {
  test(`edits the name first clicked from a second click ${when}, though its row has moved`, async ({
    page,
  }) => {
    await typeAbove(page);
    const name = nameCell(page, lower);
    const id = await name.getAttribute("id");

    await clickTwice(page, name, () => page.waitForTimeout(wait));

    const box = page.locator(`[id="${String(id)}"]`).getByRole("textbox");
    await expect(box).toBeFocused();
    await expect(box).toHaveValue(lower);
    await page.waitForTimeout(late);
    await expect(page.getByRole("grid").getByRole("textbox")).toHaveCount(1);
    // Only the record clicked has its details open, and only from a late second click.
    await expect(closeDetails(page)).toHaveCount(wait === 0 ? 0 : 1);
    if (wait !== 0) await expect(details(page, lower)).toBeVisible();
  });
}

test("opens the menu of the row whose ⋯ is pressed, though the press saves an edit that moves its row", async ({
  page,
}) => {
  await typeAbove(page);
  const more = page.getByRole("button", { name: `Actions for ${lower}` });
  // The ⋯ is past the window's edge on a table this wide.
  await more.scrollIntoViewIfNeeded();
  const box = await more.boundingBox();
  if (box === null) throw new Error("The ⋯ isn't drawn");

  // A press held long enough for the saved edit's Live row to come in before the release.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();

  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menu")).toContainText("Show details");
  await page.getByRole("menuitem", { name: "Show details" }).click();
  await expect(details(page, lower)).toBeVisible();
});

test("edits the cell first clicked, in a column one click opens nothing from", async ({
  page,
}) => {
  await typeAbove(page);
  const cell = rowOf(page, lower).locator('[id$="-description"]');
  const id = await cell.getAttribute("id");

  await clickTwice(page, cell, () => page.waitForTimeout(100));

  await expect(
    page.locator(`[id="${String(id)}"]`).getByRole("textbox"),
  ).toBeFocused();
  await expect(closeDetails(page)).toHaveCount(0);
});

test("selects a name's words dragged across, opening nothing", async ({
  page,
}) => {
  const words = nameCell(page, lower).getByText(lower, { exact: true });
  const box = await words.boundingBox();
  if (box === null) throw new Error("The name isn't drawn");
  const y = box.y + box.height / 2;

  await page.mouse.move(box.x + 1, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, y, { steps: 5 });
  await page.mouse.up();

  await page.waitForTimeout(late);
  await expect(closeDetails(page)).toHaveCount(0);
  expect(await page.evaluate("String(document.getSelection())")).not.toBe("");

  // And a click on it still shows its details
  await nameCell(page, lower).click();
  await expect(details(page, lower)).toBeVisible();
});

test.describe("on Mentions", () => {
  test.use({ storageState: signedInAs("engineeringDirector") });

  test("opens a mention's record from two clicks, the second doing nothing on the page it opened", async ({
    page,
  }) => {
    await page.goto("/mentions");

    // An unread mention's name is followed by a word for a screen reader.
    const mention = page
      .locator("[data-names-details]")
      .filter({ hasText: "Mobile Approvals" })
      .first();
    await clickTwice(page, mention, async () => {
      await expect(nameCell(page, lower)).toBeVisible();
    });

    await expect(details(page, "Mobile Approvals")).toBeVisible();
    await page.waitForTimeout(late);
    await expect(details(page, "Mobile Approvals")).toBeVisible();
    await expect(page.getByRole("grid").getByRole("textbox")).toHaveCount(0);
  });
});

test.describe("with a note open from its cell", () => {
  const written = "Offline Sync";
  const note = (page: Page) =>
    page.getByRole("region", { name: `Notes for ${written}` });
  const writing = (page: Page) =>
    note(page).getByRole("textbox", { name: "Note" });
  const question = (page: Page) =>
    page.getByRole("dialog", { name: "Discard changes to the note?" });

  const detailsTitle = (page: Page) =>
    details(page, edited).getByRole("heading", { name: edited, exact: true });

  test.beforeEach(async ({ page }) => {
    await clickTwice(page, rowOf(page, written).locator('[id$="-note"]'));
    await expect(writing(page)).toBeFocused();
  });

  // Each way to ask, and what has focus once the details show.
  const ways: readonly [
    string,
    (page: Page) => Promise<void>,
    (page: Page) => Locator,
  ][] = [
    [
      "a click on its name",
      (page) => nameCell(page, edited).click(),
      (page) => nameCell(page, edited),
    ],
    [
      "Cmd or Ctrl+Enter on its name",
      (page) => nameCell(page, edited).press("ControlOrMeta+Enter"),
      detailsTitle,
    ],
    [
      "its row's menu",
      async (page) => {
        await nameCell(page, edited).click({ button: "right" });
        await page.getByRole("menuitem", { name: "Show details" }).click();
      },
      detailsTitle,
    ],
  ];
  for (const [way, show, focused] of ways) {
    test(`asks about one being written before another record's details show, from ${way}`, async ({
      page,
    }) => {
      await page.keyboard.type("Fictional words");

      // When another feature's details are asked for, Then the note is asked about first, and kept
      await show(page);
      await question(page)
        .getByRole("button", { name: "Keep writing" })
        .click();
      await expect(writing(page)).toContainText("Fictional words");
      await expect(closeDetails(page)).toHaveCount(0);

      // And once discarded, the details show without it
      await show(page);
      await question(page).getByRole("button", { name: "Discard" }).click();
      await expect(details(page, edited)).toBeVisible();
      await expect(note(page)).toHaveCount(0);
      await expect(focused(page)).toBeFocused();
    });
  }

  test("shows its own record's details beside it, asking nothing", async ({
    page,
  }) => {
    await page.keyboard.type("Fictional words");

    await nameCell(page, written).click();

    await expect(details(page, written)).toBeVisible();
    await expect(writing(page)).toContainText("Fictional words");
  });

  test("closes one with nothing changed as another record's details show", async ({
    page,
  }) => {
    await nameCell(page, edited).click();

    await expect(details(page, edited)).toBeVisible();
    await expect(note(page)).toHaveCount(0);
  });
});
