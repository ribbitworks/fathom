// SPDX-License-Identifier: Apache-2.0

// UI tests of an Effort column on People, typed in a cell, in a person's details and for a new
// person, and of an amount's tip on keyboard focus.

import type { Page } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  addedColumn,
  discardedAfterEach,
  focusedCell,
} from "./test-columns.ts";
import { openNewPage, removedAfterEach } from "./test-private-pages.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();
const madePage = removedAfterEach();

// An Effort column added to People through New column.
async function addedEffortColumn(page: Page) {
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const name = `Fictional Handover ${String(Date.now())}`;
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Effort", exact: true }).click();
  return { name, field: await addedColumn(page, dialog, made) };
}

async function showIn(page: Page, name: string, unit: RegExp) {
  await page.getByRole("button", { name: `${name} column` }).click();
  await page.getByRole("menuitem", { name: unit }).click();
}

const personDays = /^Person-days \(/u;

test("adds an Effort column, refuses a negative amount, keeps hours, then shows person-days", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People, with an Effort column added
  const { name, field } = await addedEffortColumn(page);
  expect(field.type).toBe("effort");

  // When a negative amount is typed in a person's cell
  const cell = await focusedCell(page, field.id, made);
  await page.keyboard.type("-4");
  await page.keyboard.press("Enter");

  // Then it is refused under the row, its editor kept open with what was typed
  await expect(page.getByText(`Use 0 or more for ${name}`)).toBeVisible();
  const editor = page.getByRole("textbox", { name: `${name} in hours` });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("-4");

  // And 20, typed in its place, is kept in hours
  await editor.fill("20");
  await page.keyboard.press("Enter");
  await expect(cell).toContainText("20 h");

  // And once Show in chooses person-days, the amount shows in person-days
  await showIn(page, name, personDays);
  await expect(cell).toContainText("2.5 PD");
});

test("shows an amount in a person's details in the unit People shows, and saves one typed in another unit chosen there", async ({
  page,
}) => {
  // Given a person's 20 hours, on People shown in person-days
  const { name, field } = await addedEffortColumn(page);
  const cell = await focusedCell(page, field.id, made);
  await page.keyboard.type("20");
  await page.keyboard.press("Enter");
  await expect(cell).toContainText("20 h");
  await showIn(page, name, personDays);

  // When their details are opened, the amount is in person-days, with its hours
  await cell.hover();
  await page
    .getByRole("button", { name: "Show details of Samuel Richter" })
    .click();
  const details = page.getByRole("region", { name: "Samuel Richter" });
  await expect(
    details.getByText("2.5 person-days (20 hours)", { exact: true }),
  ).toBeVisible();

  // And it opens to be changed in person-days
  await details.getByRole("button", { name: `Change ${name}` }).click();
  await expect(
    details.getByRole("textbox", { name: `${name} in person-days` }),
  ).toHaveValue("2.5");

  // Then 6, typed once hours are chosen beside it, is saved as 6 hours, People still in person-days
  await details
    .getByRole("combobox", { name: `${name} unit` })
    .selectOption("hours");
  const inHours = details.getByRole("textbox", { name: `${name} in hours` });
  await expect(inHours).toHaveValue("20");
  await inHours.fill("6");
  await inHours.press("Enter");
  await expect(
    details.getByText("1 person-day (6 hours)", { exact: true }),
  ).toBeVisible();
  await expect(cell).toContainText("1 PD");
});

test("saves a new person's amount in the unit it was typed in, though People then shows another", async ({
  page,
}) => {
  // Given New person, opened beside People shown in person-days
  const { name } = await addedEffortColumn(page);
  await showIn(page, name, personDays);
  await page.getByRole("button", { name: "New person" }).click();
  const form = page.getByRole("region", { name: "New person" });
  await expect(
    form.getByRole("textbox", { name: `${name} in person-days` }),
  ).toBeVisible();

  // When 2 is typed once person-weeks are chosen beside the field, People is then shown in hours, and
  // the person is added
  await form
    .getByRole("combobox", { name: `${name} unit` })
    .selectOption("person-weeks");
  await form
    .getByRole("textbox", { name: `${name} in person-weeks` })
    .fill("2");
  await showIn(page, name, /^Hours$/u);
  const person = "Fictional Newcomer";
  await form.getByRole("textbox", { name: "Name", exact: true }).fill(person);
  await form
    .getByRole("textbox", { name: "ID", exact: true })
    .fill(`EMP-${String(Date.now())}`);
  // The seed drafts renaming Level to Grade, and requiring it.
  for (const required of [/^Change Position$/u, /^Change (Grade|Level)$/u]) {
    await form.getByRole("button", { name: required }).click();
    await page.getByRole("listbox").getByRole("option").first().click();
  }
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people"),
  );
  await form.getByRole("button", { name: "Add", exact: true }).click();
  const { ids } = (await (await saved).json()) as { ids: string[] };
  made.personId = String(ids[0]);

  // Then their details give 80 hours
  await expect(
    page
      .getByRole("region", { name: person })
      .getByText("80 hours", { exact: true }),
  ).toBeVisible();
});

test.describe("on a page under Mine", () => {
  test.use({ storageState: signedInAs("featureLead") });

  // Its amounts are never drafts, so no draft's tip comes before the hours.
  test("tells an amount's hours in a tip on keyboard focus", async ({
    page,
  }) => {
    // Given a row of 20 hours, shown in person-days
    const name = `Fictional handovers ${Date.now().toString(36)}`;
    const { id, columnIds } = await openNewPage(page, madePage, name, [
      { name: "Name", type: "text" },
      { name: "Work", type: "effort" },
    ]);
    const [nameId, workId] = columnIds;
    const added = await send(page, "POST", `/api/private-pages/${id}/rows`, {
      texts: { [String(nameId)]: "Fictional handover" },
      efforts: { [String(workId)]: 20 },
    });
    expect(added.ok, JSON.stringify(added.body)).toBe(true);
    const units = JSON.stringify({ [String(workId)]: "person-days" });
    await page.goto(`/mine/${id}?units=${encodeURIComponent(units)}`);
    const row = page
      .getByRole("grid", { name })
      .getByRole("row")
      .filter({ hasText: "Fictional handover" });
    await expect(row).toContainText("2.5 PD");

    // When its cell is reached from the keyboard
    await row.locator(`[id^="cell-"][id$="-${String(nameId)}"]`).focus();
    await page.keyboard.press("ArrowRight");

    // Then its tip gives the hours
    await expect(
      page.getByRole("tooltip").filter({ hasText: "20 hours" }),
    ).toBeVisible();
  });
});
