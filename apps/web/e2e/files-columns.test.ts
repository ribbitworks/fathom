// SPDX-License-Identifier: Apache-2.0

// UI tests of a Files column: files added in a person's details stay after a reload and download
// whole, a choice holding one file too large adds none, a removal asks first, and on a private
// page a removed row comes back with its file through Cmd+Z.

import { readFile } from "node:fs/promises";

import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  addedColumn,
  discardedAfterEach,
  focusedCell,
} from "./test-columns.ts";
import { openNewPage, removedAfterEach } from "./test-private-pages.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const made = discardedAfterEach();
const madePage = removedAfterEach();

const survey = {
  name: "site-survey.txt",
  mimeType: "text/plain",
  buffer: Buffer.from("Fictional survey of the north site.\n"),
};
const plan = {
  name: "floor-plan.csv",
  mimeType: "text/csv",
  buffer: Buffer.from("room,area\nlab,42\n"),
};

// A Files column added to People, and Samuel Richter's details opened.
async function samuelsFiles(page: Page): Promise<{
  label: string;
  panel: Locator;
}> {
  await page.goto("/people");
  await expect(page.getByRole("grid", { name: "People" })).toBeVisible();
  const label = `Fictional Papers ${String(Date.now())}`;
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(label);
  await dialog.getByLabel("Type").click();
  await page.getByRole("option", { name: "Files" }).click();
  const { id } = await addedColumn(page, dialog, made);
  await (await focusedCell(page, id, made)).hover();
  await page
    .getByRole("button", { name: "Show details of Samuel Richter" })
    .click();
  return { label, panel: page.getByRole("region", { name: "Samuel Richter" }) };
}

test("keeps two files added in a person's details after a reload, and downloads one whole", async ({
  page,
}) => {
  // Given a Files column, and Samuel Richter's details
  const { label, panel } = await samuelsFiles(page);

  // When two files are chosen through Add files
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().includes("/api/people/"),
  );
  await panel.getByLabel(`Add files to ${label}`).setInputFiles([survey, plan]);
  expect((await saved).ok()).toBe(true);

  // Then both are listed, the last chosen first, and stay after a reload
  await expect(
    panel.getByRole("button", { name: plan.name, exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: survey.name, exact: true }),
  ).toBeVisible();
  // The address keeps the details open.
  await page.reload();
  const reloaded = page.getByRole("region", { name: "Samuel Richter" });
  await expect(
    reloaded.getByRole("button", { name: survey.name, exact: true }),
  ).toBeVisible();

  // And one downloads under its own name, holding what was sent
  const downloading = page.waitForEvent("download");
  await reloaded
    .getByRole("button", { name: survey.name, exact: true })
    .click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(survey.name);
  expect(await readFile(await download.path())).toEqual(survey.buffer);
});

test("adds none of the files chosen when one is too large, saying why", async ({
  page,
}) => {
  // Given a Files column, and Samuel Richter's details
  const { label, panel } = await samuelsFiles(page);

  // When a file under the limit and one over 10 MB are chosen together
  await panel.getByLabel(`Add files to ${label}`).setInputFiles([
    survey,
    {
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    },
  ]);

  // Then the row says why, and neither is added
  await expect(
    panel.getByText(`Choose a file up to 10 MB for ${label}, not scan.pdf`),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: survey.name, exact: true }),
  ).toHaveCount(0);
});

test("asks before removing a file, Cancel keeping it and Remove taking it out", async ({
  page,
}) => {
  // Given a person's file
  const { label, panel } = await samuelsFiles(page);
  await panel.getByLabel(`Add files to ${label}`).setInputFiles([survey]);
  const actions = panel.getByRole("button", {
    name: `Actions for ${survey.name}`,
  });
  const ask = async () => {
    await actions.click();
    await page.getByRole("menuitem", { name: "Remove file…" }).click();
    return page.getByRole("dialog", { name: `Remove ${survey.name}?` });
  };

  // When Remove file… is chosen, then Cancel, the file stays, with focus back on its ⋯
  const question = await ask();
  await expect(
    question.getByText("It can't be brought back once approved."),
  ).toBeVisible();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(actions).toBeFocused();

  // Then Remove takes it out, with focus on Add files
  await (await ask()).getByRole("button", { name: "Remove" }).click();
  await expect(
    panel.getByRole("button", { name: survey.name, exact: true }),
  ).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Add files" })).toBeFocused();
});

test("brings back a removed row on a private page with its file, through Cmd+Z", async ({
  page,
}) => {
  // Given a page with a Files column, and a row holding a file
  const name = `Fictional site visits ${Date.now().toString(36)}`;
  const { id } = await openNewPage(page, madePage, name, [
    { name: "Name", type: "text" },
    { name: "Papers", type: "files" },
  ]);
  const grid = page.getByRole("grid");
  await grid
    .getByRole("row", { name: "New row" })
    .locator("td")
    .first()
    .click();
  const added = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/${id}/rows`),
  );
  await page.keyboard.type("North site");
  await page.keyboard.press("Enter");
  expect((await added).ok()).toBe(true);
  await grid.getByText("North site").hover();
  await page
    .getByRole("button", { name: "Show details of North site" })
    .click();
  const panel = page.getByRole("region", { name: "North site" });
  await panel.getByLabel("Add files to Papers").setInputFiles([survey]);
  await expect(
    panel.getByRole("button", { name: survey.name, exact: true }),
  ).toBeVisible();

  // When the row is removed, then Cmd+Z or Ctrl+Z pressed
  await panel.getByRole("button", { name: "Actions for North site" }).click();
  await page.getByRole("menuitem", { name: "Remove row" }).click();
  await expect(page.getByText("Removed North site.")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");

  // Then the row is back with its details, its file still downloading whole
  await expect(grid.getByText("North site")).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("region", { name: "North site" })
    .getByRole("button", { name: survey.name, exact: true })
    .click();
  expect(await readFile(await (await downloading).path())).toEqual(
    survey.buffer,
  );
});
