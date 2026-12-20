// SPDX-License-Identifier: Apache-2.0

// UI tests of a private page's columns: New column's refusals, with focus where they are, a column
// added, undone and filled in, a column changed and removed from its menu, removing one a calculated
// column works out from turned off, and New column turned off on a page of the most columns.

import {
  mostColumnsAtOnce,
  privatePageCaps,
  tooManyColumns,
} from "@fathom/shared";
import { signedInAs } from "./test-accounts.ts";
import { expect, test, undoneAfterEach } from "./test-fixtures.ts";
import { openNewPage } from "./test-private-pages.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("featureLead") });

const { undoAfter } = undoneAfterEach();
const pageName = () => `Fictional follow-ups ${Date.now().toString(36)}`;

test("refuses a missing name and a taken one, then adds a column, which Cmd+Z takes away", async ({
  page,
}) => {
  // Given a page with one column, and its New column
  await openNewPage(page, undoAfter, pageName(), [
    { name: "Name", type: "text" },
  ]);
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  const name = dialog.getByRole("textbox", { name: "Name" });
  const add = dialog.getByRole("button", { name: "Add column" });
  let sent = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/columns")) sent += 1;
  });

  // When it's added with no name, then with the first column's
  await add.click();
  await expect(dialog.getByText("Name needed")).toBeVisible();
  await expect(name).toBeFocused();
  await name.fill("name");
  await add.click();

  // Then each is refused under Name, with focus there and nothing sent
  await expect(dialog.getByText("Another column has that name.")).toBeVisible();
  await expect(name).toBeFocused();
  expect(sent).toBe(0);

  // When it has a name of its own and is a Duration
  await name.fill("Length");
  await dialog.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Duration", exact: true }).click();
  await add.click();

  // Then it's on the page at once, with no draft
  const heading = page.getByRole("button", { name: /^Length column/u });
  await expect(heading).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^Private \(/u })).toBeHidden();

  // And Cmd+Z or Ctrl+Z takes it away
  await page.keyboard.press("ControlOrMeta+z");
  await expect(heading).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /^Name column/u }),
  ).toBeVisible();
  await expect(heading).toBeHidden();
});

test("fills in a column just added, its values there once the page is read again", async ({
  page,
}) => {
  // Given a Duration column just added
  const name = pageName();
  await openNewPage(page, undoAfter, name, [{ name: "Name", type: "text" }]);
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Length");
  await dialog.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Duration", exact: true }).click();
  await dialog.getByRole("button", { name: "Add column" }).click();
  await expect(dialog).toBeHidden();

  // When a row is typed with a value in it
  const grid = page.getByRole("grid", { name });
  await grid
    .getByRole("row", { name: "New row" })
    .locator("td")
    .first()
    .click();
  await page.keyboard.type("Fictional title");
  await page.keyboard.press("Tab");
  await page.keyboard.type("3");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/rows"),
  );
  await page.keyboard.press("Enter");
  expect((await saved).ok()).toBe(true);

  // Then the page holds it
  await page.reload();
  await expect(
    grid.getByRole("row").filter({ hasText: "Fictional title" }),
  ).toContainText("3 wk");
});

test("renames a column from its menu, and asks before removing it from the dialog", async ({
  page,
}) => {
  // Given a page with two columns
  await openNewPage(page, undoAfter, pageName(), [
    { name: "Name", type: "text" },
    { name: "Notes", type: "text" },
  ]);
  const edit = async (column: string) => {
    await page.getByRole("button", { name: `${column} column` }).click();
    await page.getByRole("menuitem", { name: "Edit column…" }).click();
  };
  const dialog = page.getByRole("dialog", { name: "Edit column" });

  // When the second is renamed
  await edit("Notes");
  await dialog.getByRole("textbox", { name: "Name" }).fill("Remarks");
  await dialog.getByRole("button", { name: "Save" }).click();

  // Then its heading says so
  const renamed = page.getByRole("button", { name: /^Remarks column/u });
  await expect(renamed).toBeVisible();

  // When it's removed from its dialog, and the question is left with Esc
  await edit("Remarks");
  const remove = dialog.getByRole("button", { name: "Remove column…" });
  await remove.click();
  const question = page.getByRole("dialog", {
    name: "Remove the Remarks column?",
  });
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");

  // Then the dialog stays, with focus back on its button
  await expect(question).toBeHidden();
  await expect(remove).toBeFocused();

  // And Remove takes the column away
  await remove.click();
  await question.getByRole("button", { name: "Remove" }).click();
  await expect(renamed).toBeHidden();
  await expect(dialog).toBeHidden();

  // And focus goes to New column, as the column's heading has gone
  await expect(page.getByRole("button", { name: "New column" })).toBeFocused();

  // And the first column, which names each row, offers no removal
  await edit("Name");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeVisible();
  await expect(remove).toBeHidden();
});

test("turns off New column on a page of the most columns, saying why", async ({
  page,
}) => {
  // Given a page of as many columns as a page holds, made through the API
  const columns = Array.from({ length: mostColumnsAtOnce }, (_, index) => ({
    name: `Column ${String(index + 1)}`,
    type: "text" as const,
  }));
  const { id } = await openNewPage(page, undoAfter, pageName(), columns);
  for (
    let added = mostColumnsAtOnce;
    added < privatePageCaps.columns;
    added++
  ) {
    const answer = await send(
      page,
      "POST",
      `/api/private-pages/${id}/columns`,
      {
        name: `Column ${String(added + 1)}`,
        type: "text",
        visibility: "general",
      },
    );
    expect(answer.ok, JSON.stringify(answer.body)).toBe(true);
  }

  // When the page is read again
  await page.reload();

  // Then New column is turned off, with the reason above the table
  await expect(page.getByRole("button", { name: "New column" })).toBeDisabled();
  await expect(page.getByText(tooManyColumns)).toBeVisible();
});

test("turns off removing a column a calculated column works out from, saying which", async ({
  page,
}) => {
  // Given a page whose Chase by works out from its Raised
  const { id, columnIds } = await openNewPage(page, undoAfter, pageName(), [
    { name: "Item", type: "text" },
    { name: "Raised", type: "date" },
  ]);
  const answer = await send(page, "POST", `/api/private-pages/${id}/columns`, {
    name: "Chase by",
    type: "calculated_date",
    visibility: "general",
    calculation: {
      start: { column: columnIds.at(1) },
      add: { length: { amount: 10, unit: "wd" } },
    },
  });
  expect(answer.ok, JSON.stringify(answer.body)).toBe(true);
  await page.reload();

  // When Raised's menu is opened
  await page.getByRole("button", { name: "Raised column" }).click();

  // Then Remove column… is turned off, saying which column works out from it
  const remove = page.getByRole("menuitem", { name: "Remove column…" });
  await expect(remove).toHaveAttribute("aria-disabled", "true");
  await expect(remove).toHaveAccessibleDescription("Chase by uses Raised.");

  // And so is the button in its dialog
  await page.getByRole("menuitem", { name: "Edit column…" }).click();
  const button = page
    .getByRole("dialog", { name: "Edit column" })
    .getByRole("button", { name: "Remove column…" });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleDescription("Chase by uses Raised.");
});
