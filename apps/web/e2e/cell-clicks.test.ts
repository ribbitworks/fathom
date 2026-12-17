// SPDX-License-Identifier: Apache-2.0

// UI tests of one click and two in a table's cells: one shows a record's details or its note, and two
// edit; a second click that comes late, over a panel just opened, or over a question, does no harm;
// and a tap shows the details at once.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { clickTwice, nameCell, openDetailsOf } from "./test-details.ts";
import { changesSent } from "./test-requests.ts";

// With less motion a closing panel goes at once, rather than sliding away.
test.use({
  storageState: signedInAs("productManager"),
  reducedMotion: "reduce",
});

// Past a name's wait for a second click, so what it would open has had its time to.
const late = 350;

// The box a cell is edited in, which stands in for its value.
const editor = (page: Page) => page.getByRole("grid").getByRole("textbox");

const detailsOf = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

const closeDetails = (page: Page) =>
  page.getByRole("button", { name: "Close details" });

const note = (page: Page) => page.getByRole("region", { name: "Notes" });

const noteCell = (page: Page, name: string) =>
  page
    .getByRole("row")
    .filter({ has: nameCell(page, name) })
    .locator('[id$="-note"]');

test.beforeEach(async ({ page }) => {
  await page.goto("/features");
  await expect(nameCell(page, "Report Builder")).toBeVisible();
});

test("shows a feature's details from one click on its name, with focus still there, until Esc", async ({
  page,
}) => {
  const name = nameCell(page, "Report Builder");

  await name.click();

  await expect(detailsOf(page, "Report Builder")).toBeVisible();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-expanded", "true");
  await expect(name).toHaveCSS("box-shadow", /0px 0px 0px 2px inset$/u);
  await page.keyboard.press("Escape");
  await expect(closeDetails(page)).toHaveCount(0);
  await expect(name).toBeFocused();
});

test("edits a name from two clicks, never showing its details", async ({
  page,
}) => {
  const name = nameCell(page, "Report Builder");

  await clickTwice(page, name);

  await expect(editor(page)).toBeFocused();
  await page.waitForTimeout(late);
  await expect(closeDetails(page)).toHaveCount(0);
});

test("edits a name from a second click after its details opened, which stay", async ({
  page,
}) => {
  const name = nameCell(page, "Report Builder");

  await clickTwice(page, name, () =>
    expect(detailsOf(page, "Report Builder")).toBeVisible(),
  );

  await expect(editor(page)).toBeFocused();
  await expect(detailsOf(page, "Report Builder")).toBeVisible();
});

test("opens a note to read from one click, and to write at its end from two, though the panel covers the cell", async ({
  page,
}) => {
  const changes = changesSent(page);
  const cell = page
    .locator('[id^="cell-"][id$="-note"]')
    .filter({ hasText: /\S/u })
    .first();

  // When the cell is clicked once, Then the note shows to read, with focus on its cell
  await cell.click();
  await expect(note(page)).toBeVisible();
  await expect(cell).toBeFocused();
  const writing = note(page).getByRole("textbox", { name: "Note" });
  await expect(writing).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(note(page)).toHaveCount(0);

  // When it's clicked twice, Then what is typed goes after its last words
  await clickTwice(page, cell);
  await expect(writing).toBeFocused();
  await page.keyboard.type(" Fictional end");
  await expect(writing).toHaveText(/ Fictional end$/u);
  expect(changes).toEqual([]);
});

test("only selects an empty note's cell from one click", async ({ page }) => {
  const cell = noteCell(page, "Report Builder");

  await cell.click();

  await expect(cell).toBeFocused();
  await page.waitForTimeout(late);
  await expect(note(page)).toHaveCount(0);
});

test("asks once before unsaved writing is left, and a late second click answers nothing", async ({
  page,
}) => {
  // Given a note being written from a feature's details
  await openDetailsOf(page, "Report Builder");
  await page.getByRole("button", { name: "Open Notes" }).press("Enter");
  const writing = page.getByRole("textbox", { name: "Note" });
  await writing.fill("Fictional words");

  // When another feature's name is clicked twice, the second once the question is open
  const question = page.getByRole("dialog", {
    name: "Discard changes to the note?",
  });
  await clickTwice(page, nameCell(page, "Scheduler API"), () =>
    expect(question).toBeVisible(),
  );

  // Then the question waits for an answer, and what was written is kept
  await question.getByRole("button", { name: "Keep writing" }).click();
  await expect(writing).toHaveText("Fictional words");

  // And once discarded, the other feature's details show
  await openDetailsOf(page, "Scheduler API");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(detailsOf(page, "Scheduler API")).toBeVisible();
});

test("opens details with Cmd or Ctrl+Enter in the Name cell, with focus on their title", async ({
  page,
}) => {
  await nameCell(page, "Report Builder").press("ControlOrMeta+Enter");

  await expect(
    detailsOf(page, "Report Builder").getByRole("heading", {
      name: "Report Builder",
    }),
  ).toBeFocused();
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("shows a feature's details from a tap on its name, and edits nothing from two", async ({
    page,
  }) => {
    const name = nameCell(page, "Report Builder");

    await name.tap();
    await name.tap();

    await expect(detailsOf(page, "Report Builder")).toBeVisible();
    await expect(editor(page)).toHaveCount(0);
  });
});

test("draws no button over a name pointed at with focus, only the ⋯ at the row's end", async ({
  page,
}) => {
  const name = nameCell(page, "Report Builder");
  await name.focus();
  await name.hover();

  const buttons = page
    .getByRole("row")
    .filter({ has: name })
    .getByRole("button");
  await expect(buttons).toHaveCount(1);
  await expect(buttons).toHaveAccessibleName("Actions for Report Builder");
  await expect(buttons).toHaveCSS("opacity", "1");
});

test("opens a note from its row in the details, and from its button once the keyboard reaches it", async ({
  page,
}) => {
  // Given a feature's details, where the note's button is unseen
  await openDetailsOf(page, "Report Builder");
  const details = detailsOf(page, "Report Builder");
  const button = details.getByRole("button", { name: "Open Notes" });
  await expect(button).toHaveCSS("opacity", "0");

  // When the row is clicked, Then the note opens
  await details.getByText("Notes", { exact: true }).click();
  await expect(note(page)).toBeVisible();

  // When it's closed from the keyboard, Then its button shows, with focus, and Enter opens it again
  await page.getByRole("button", { name: "Close note" }).focus();
  await page.keyboard.press("Enter");
  await expect(note(page)).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(note(page)).toBeVisible();
});
