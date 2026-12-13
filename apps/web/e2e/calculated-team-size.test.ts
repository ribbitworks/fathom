// SPDX-License-Identifier: Apache-2.0

// UI tests of a Calculated end date on Proposals: each field it needs named, a fixed team of no one
// refused, and the column added once its team is a number of people, working out each day; and a
// team size's End leaving out a Date column chosen in its Start, but offering a cycle.

import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

const chooserIn =
  (page: Page, dialog: Locator) => async (label: string, option: string) => {
    await dialog.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };

test("names each field needed, refuses no people, then adds an end date for a fixed team", async ({
  page,
}) => {
  // Given the Product Manager in New column on Proposals, adding a Calculated end date
  await page.goto("/projects");
  await page.getByRole("tab", { name: "Proposals" }).click();
  const grid = page.getByRole("grid", { name: "Proposals" });
  await expect(grid).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  const name = `Fictional Wrap-up ${String(Date.now())}`;
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  const choose = chooserIn(page, dialog);
  await choose("Type", "Calculated end date");

  // When it's added with nothing chosen
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then each field is named as needed
  await expect(dialog.getByText("Start needed")).toBeVisible();
  await expect(dialog.getByText("Effort needed")).toBeVisible();
  await expect(dialog.getByText("Team size needed")).toBeVisible();

  // When its team is a fixed number of no one
  await choose("Start", "Kick-off");
  await choose("Effort", "Effort");
  await choose("Team size", "A fixed number");
  const people = dialog.getByRole("textbox", { name: "People" });
  await people.fill("0");
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then it's refused under People, and the dialog stays open
  await expect(people).toHaveAccessibleDescription(
    "People needs to be a number above 0",
  );

  // And once the team is 2.5 people, the column is added with that team
  await people.fill("2.5");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/proposals/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const sent = (await saved).request().postDataJSON() as {
    calculation: unknown;
  };
  expect(sent.calculation).toMatchObject({ team: { people: 2.5 } });
  await expect(dialog).toBeHidden();

  // And a proposal with a Kick-off and an Effort shows the day it ends
  await expect(
    grid.getByRole("columnheader").filter({ hasText: name }),
  ).toBeVisible();
  const headings = await grid.getByRole("columnheader").allTextContents();
  const column = headings.findIndex((heading) => heading.includes(name));
  expect(column).toBeGreaterThan(0);
  const row = grid.getByRole("row", { name: /Harbour Cranes Upgrade/u });
  await expect(row.getByRole("gridcell").nth(column)).toHaveText(
    /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/u,
  );
});

test("leaves out of a team size's End the Date column chosen in its Start", async ({
  page,
}) => {
  // Given the Product Manager in New column on Proposals, adding a Calculated team size from Kick-off
  await page.goto("/projects");
  await page.getByRole("tab", { name: "Proposals" }).click();
  await expect(page.getByRole("grid", { name: "Proposals" })).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  const choose = chooserIn(page, dialog);
  await choose("Type", "Calculated team size");
  await choose("Start", "Kick-off");

  // When End is opened
  await dialog.getByRole("combobox", { name: "End", exact: true }).click();

  // Then Kick-off isn't offered, but A fixed date and Today are
  await expect(
    page.getByRole("option", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "A fixed date", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Kick-off", exact: true }),
  ).toHaveCount(0);
});

test("offers in a team size's End the cycle chosen in its Start", async ({
  page,
}) => {
  // Given the Product Manager in New column on Features, adding a Calculated team size
  await page.goto("/features");
  await expect(page.getByRole("grid", { name: "Features" })).toBeVisible();
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  const choose = chooserIn(page, dialog);
  await choose("Type", "Calculated team size");

  // When Start cycle is the Start
  await choose("Start", "Start cycle");

  // Then End offers it too, so a team size can work out within one cycle
  await choose("End", "Start cycle");
  await expect(
    dialog.getByRole("combobox", { name: "End", exact: true }),
  ).toHaveValue("Start cycle");
});
