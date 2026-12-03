// SPDX-License-Identifier: Apache-2.0

// UI tests of the Reports to picker on People: each manager offered is described under their name,
// so two with the same name are told apart, and the one named is offered before their reports.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("describes each manager in a Reports to cell's picker by position, then whom they report to or their team, under the name", async ({
  page,
}) => {
  // Given the Engineering Operations Manager on People, with one person found
  await page.goto("/people");
  const changes = changesSent(page);
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const managerCell = page.locator('[id^="cell-"][id$="-managerId"]').first();
  await expect(managerCell).toContainText("Atmananda Ganaka");

  // When the person's Reports to cell is opened
  await managerCell.click();
  await page.keyboard.press("Enter");

  // Then every manager offered has a description under their name, such as Max Munk's position and
  // whom he reports to
  const options = page.getByRole("option");
  await expect(options.first()).toHaveText("No manager");
  const managers = options.filter({ hasNot: page.getByText("No manager") });
  expect(await managers.count()).toBeGreaterThan(1);
  for (const option of await managers.all()) {
    await expect(option.locator("p")).toHaveText(/\S/);
  }
  await page.keyboard.type("Max");
  await expect(page.getByRole("option", { name: /^Max Munk/ })).toHaveText(
    "Max MunkEngineering Manager, reports to Mateo Quintero Reynoso",
  );

  // And Esc leaves the manager as it was, with nothing sent to be saved
  await page.keyboard.press("Escape");
  await expect(managerCell).toContainText("Atmananda Ganaka");
  expect(changes).toEqual([]);
});

test("offers the manager whose name is typed before those who report to them", async ({
  page,
}) => {
  // Given a person's Reports to cell open
  await page.goto("/people");
  const changes = changesSent(page);
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  await page.locator('[id^="cell-"][id$="-managerId"]').first().click();
  await page.keyboard.press("Enter");

  // When the name of a manager others report to is typed
  await page.keyboard.type("Lorenza");

  // Then they come first, before Atmananda Ganaka, whose description names them
  await expect(page.getByRole("option")).toHaveText([
    /^Lorenza Thiel/,
    /^Atmananda Ganaka.*reports to Lorenza Thiel$/,
  ]);
  // And Enter would pick them
  await expect(page.locator("[data-combobox-selected]")).toHaveText(
    /^Lorenza Thiel/,
  );

  // And Esc leaves the manager as it was
  await page.keyboard.press("Escape");
  expect(changes).toEqual([]);
});
