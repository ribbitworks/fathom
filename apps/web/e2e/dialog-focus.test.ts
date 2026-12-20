// SPDX-License-Identifier: Apache-2.0

// UI tests of where focus starts in a dialog and goes once it closes. Each leaves no change behind.

import type { Page } from "@playwright/test";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openNewPage } from "./test-private-pages.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const viewName = "Fictional focus view";
const { undoAfter } = undoneAfterEach();

// Deletes the view a test saves, found by its name, so it goes even where the test stopped before
// learning its ID.
async function deleteSavedView(page: Page) {
  const { ok, body } = await send(page, "GET", "/api/views/people");
  // The Administrator sees no People.
  if (!ok) return;
  for (const view of body as { id: string; name: string }[]) {
    if (view.name === viewName)
      await send(page, "DELETE", `/api/views/people/${view.id}`);
  }
}

const views = (page: Page) => page.getByRole("button", { name: /^Views/u });

// Opens Save view from the Views menu on People, with a search so there is a view to save.
async function openSaveView(page: Page) {
  undoAfter(deleteSavedView);
  await page.goto("/people?search=a");
  await views(page).click();
  await page.getByRole("menuitem", { name: "Save view…" }).click();
  return page.getByRole("dialog", { name: "Save view" });
}

test("puts focus back on the Views button once Save view saves", async ({
  page,
}) => {
  // Given Save view opened from the Views menu
  const dialog = await openSaveView(page);

  // When a view is saved
  await dialog.getByRole("textbox", { name: "Name" }).fill(viewName);
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(dialog).toBeHidden();

  // Then focus is on the Views button
  await expect(views(page)).toBeFocused();
});

test("puts focus back on the Views button once Save view is cancelled", async ({
  page,
}) => {
  // Given Save view opened from the Views menu
  const dialog = await openSaveView(page);

  // When it is cancelled
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  // Then focus is on the Views button
  await expect(views(page)).toBeFocused();
});

// The text of the row whose cell has focus, or null where focus is on no cell.
const focusedRow = (page: Page) =>
  page.evaluate<string | null>(
    `document.activeElement?.closest('[role="gridcell"], td') == null ? null : document.activeElement.closest("tr")?.textContent ?? ""`,
  );

for (const [way, openMenu] of [
  [
    "⋯",
    (page: Page) =>
      page
        .getByRole("button", { name: "Actions for Mobile Approvals" })
        .first()
        .click(),
  ],
  [
    "right-click",
    (page: Page) =>
      page
        .getByRole("gridcell", { name: "Mobile Approvals" })
        .first()
        .click({ button: "right" }),
  ],
] as const) {
  test(`puts focus back in the row once Approve's question, from its ${way}, is left with Esc`, async ({
    page,
  }) => {
    // Given Approve draft… chosen from a drafted feature's menu on Features
    await page.goto("/features");
    await openMenu(page);
    await page.getByRole("menuitem", { name: /^Approve draft/u }).click();
    const question = page.getByRole("dialog");
    await expect(question).toBeVisible();

    // When it is left with Esc
    await page.keyboard.press("Escape");
    await expect(question).toBeHidden();

    // Then focus is on a cell of the feature's row
    await expect.poll(() => focusedRow(page)).toContain("Mobile Approvals");

    // And the Down arrow moves on from it
    await page.keyboard.press("ArrowDown");
    await expect
      .poll(async () => {
        const row = await focusedRow(page);
        return row !== null && !row.includes("Mobile Approvals");
      })
      .toBe(true);
  });
}

test("puts focus back in the row once Approve's question, from a list's ⋯, is left with Esc", async ({
  page,
}) => {
  // Given Approve draft… chosen from a drafted list's ⋯ on Lists
  await page.goto("/lists");
  await page.getByRole("button", { name: "Actions for Positions" }).click();
  await page.getByRole("menuitem", { name: /^Approve draft/u }).click();
  const question = page.getByRole("dialog");
  await expect(question).toBeVisible();

  // When it is left with Esc
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();

  // Then focus is on a cell of the list's row
  await expect.poll(() => focusedRow(page)).toContain("Positions");
});

test("puts focus back on a column's heading once Edit column… and Change class… save", async ({
  page,
}) => {
  // Given a page of the user's own with a Notes column
  await openNewPage(
    page,
    undoAfter,
    `Fictional focus page ${Date.now().toString(36)}`,
    [
      { name: "Name", type: "text" },
      { name: "Notes", type: "text" },
    ],
  );

  // When Notes is renamed in Edit column…, with Enter
  await page.getByRole("button", { name: /^Notes column/u }).click();
  await page.getByRole("menuitem", { name: "Edit column…" }).click();
  const name = page.getByRole("dialog").getByRole("textbox", { name: "Name" });
  await expect(name).toBeFocused();
  await name.fill("Remarks");
  await name.press("Enter");

  // Then focus is on its heading, under its new name
  const heading = page.getByRole("button", { name: /^Remarks column/u });
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(heading).toBeFocused();

  // When its class is changed to Personal
  await heading.click();
  await page.getByRole("menuitem", { name: "Change class…" }).click();
  const classes = page.getByRole("dialog");
  await classes.getByRole("radio", { name: "Personal" }).check();
  await classes.getByRole("button", { name: "Change" }).click();

  // Then focus is back on its heading
  await expect(classes).toBeHidden();
  await expect(heading).toBeFocused();
});

test.describe("as the Administrator", () => {
  test.use({ storageState: signedInAs("fathomAdministrator") });

  test("starts New account on Name, once the roles have come", async ({
    page,
  }) => {
    // Given Accounts
    await page.goto("/accounts");

    // When New account is opened
    await page.getByRole("button", { name: "New account" }).click();

    // Then focus is on Name
    await expect(
      page.getByRole("dialog").getByRole("textbox", { name: "Name" }),
    ).toBeFocused();
  });

  test("puts focus in Name, the first field refused, when New account is created with nothing typed", async ({
    page,
  }) => {
    // Given New account, with nothing typed
    await page.goto("/accounts");
    await page.getByRole("button", { name: "New account" }).click();
    const dialog = page.getByRole("dialog", { name: "New account" });

    // When the account is created
    await dialog.getByRole("button", { name: "Create account" }).click();

    // Then Name and Email address are refused, and focus is in Name
    const name = dialog.getByRole("textbox", { name: "Name" });
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(
      dialog.getByRole("textbox", { name: "Email address" }),
    ).toHaveAttribute("aria-invalid", "true");
    await expect(name).toBeFocused();
  });
});
