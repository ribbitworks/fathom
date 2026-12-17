// SPDX-License-Identifier: Apache-2.0

// UI tests of a Files column: files added in a person's details stay after a reload and download
// whole, a choice holding one file too large adds none, a removal asks first, and on a private
// page a removed row comes back with its file through Cmd+Z; Enter on a person's Files cell opens
// their details at Add files, wide or narrow, and a screenshot pasted into the cell is saved; a
// seeded image's preview shows beside a project's details, closes on Esc and opens after a reload;
// and a seeded PDF's preview draws its pages, its second's scan through pdf.js's decoder for scans.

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
import { projectDetails } from "./test-projects.ts";
import { clickTwice, openDetailsOf } from "./test-details.ts";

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

// The page's own classes a paste is made of, which the UI tests' types, made for Node, don't name.
declare const DataTransfer: new () => {
  items: { add: (file: unknown) => void };
};
declare const ClipboardEvent: new (
  type: string,
  init: { clipboardData: unknown; bubbles: boolean },
) => unknown;
declare const File: new (
  parts: unknown[],
  name: string,
  init: { type: string },
) => unknown;

// A Files column added to People, with focus on Samuel Richter's cell in it.
async function samuelsCell(page: Page): Promise<{
  label: string;
  cell: Locator;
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
  return { label, cell: await focusedCell(page, id, made) };
}

// A Files column added to People, and Samuel Richter's details opened.
async function samuelsFiles(page: Page): Promise<{
  label: string;
  panel: Locator;
}> {
  const { label } = await samuelsCell(page);
  await openDetailsOf(page, "Samuel Richter");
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

test("shows a person's files from one click on their Files cell, and goes to Add files from two", async ({
  page,
}) => {
  // Given a person with a file, their details closed
  const { label, cell } = await samuelsCell(page);
  await openDetailsOf(page, "Samuel Richter");
  const panel = page.getByRole("region", { name: "Samuel Richter" });
  await panel.getByLabel(`Add files to ${label}`).setInputFiles([survey]);
  await expect(cell).toContainText(survey.name);
  await panel.getByRole("button", { name: "Close details" }).click();
  await expect(panel).toHaveCount(0);

  // When the cell is clicked, Then their details show the file, with focus still on the cell
  await cell.click();
  await expect(
    panel.getByRole("button", { name: survey.name, exact: true }),
  ).toBeInViewport();
  await expect(cell).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  // When it's clicked twice, Then focus is on Add files
  await clickTwice(page, cell, 100);
  await expect(panel.getByRole("button", { name: "Add files" })).toBeFocused();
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
    question.getByText("Once approved, the file can't be restored."),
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
  await openDetailsOf(page, "North site");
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

// Presses Enter on Samuel Richter's Files cell, and gives his details, beside the table or, on a
// narrow screen, over it.
async function enterOnCell(
  page: Page,
  shown: "region" | "dialog",
): Promise<Locator> {
  await samuelsCell(page);
  await page.keyboard.press("Enter");
  return page.getByRole(shown, { name: "Samuel Richter" });
}

test("opens a person's details at Add files from Enter on their Files cell", async ({
  page,
}) => {
  const panel = await enterOnCell(page, "region");
  await expect(panel.getByRole("button", { name: "Add files" })).toBeFocused();
});

test("opens a person's details at Add files, in view, from Enter on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 900 });
  const panel = await enterOnCell(page, "dialog");
  const addFiles = panel.getByRole("button", { name: "Add files" });
  await expect(addFiles).toBeFocused();
  await expect(addFiles).toBeInViewport();
});

test("saves a screenshot pasted into a person's Files cell, named by the day", async ({
  page,
}) => {
  // Given Samuel Richter's Files cell, with focus
  const { cell } = await samuelsCell(page);

  // When a PNG the browser names image.png is pasted into it
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().includes("/api/people/"),
  );
  await cell.evaluate(
    (target: { dispatchEvent: (event: unknown) => boolean }) => {
      const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
      const data = new DataTransfer();
      data.items.add(
        new File([new Uint8Array(png)], "image.png", { type: "image/png" }),
      );
      target.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    },
  );
  expect((await saved).ok()).toBe(true);

  // Then the cell names it by the day
  await expect(cell).toContainText(
    /Screenshot \d{4}-\d{2}-\d{2} at \d{2}\.\d{2}\.\d{2}\.png/u,
  );
});

// The share of a page of a PDF's preview drawn dark.
const darkShare = (canvas: Locator) =>
  canvas.evaluate(
    (drawn: {
      width: number;
      height: number;
      getContext: (kind: "2d") => {
        getImageData: (
          x: number,
          y: number,
          width: number,
          height: number,
        ) => { data: ArrayLike<number> };
      };
    }) => {
      if (drawn.width === 0) return 0;
      const pixels = Array.from(
        drawn.getContext("2d").getImageData(0, 0, drawn.width, drawn.height)
          .data,
      );
      const dark = pixels.filter((value, at) => at % 4 === 0 && value < 64);
      return dark.length / (pixels.length / 4);
    },
  );

// Whether a page of a PDF's preview has anything dark drawn on it, as its words are.
const inked = (canvas: Locator) =>
  canvas.evaluate(
    (drawn: {
      width: number;
      height: number;
      getContext: (kind: "2d") => {
        getImageData: (
          x: number,
          y: number,
          width: number,
          height: number,
        ) => { data: ArrayLike<number> };
      };
    }) =>
      drawn.width > 0 &&
      Array.from(
        drawn.getContext("2d").getImageData(0, 0, drawn.width, drawn.height)
          .data,
      ).some((value, index) => index % 4 !== 3 && value < 128),
  );

test.describe("a file's preview", () => {
  test.use({ storageState: signedInAs("productManager") });

  test("shows a seeded image beside a project's details, closes on Esc, and opens again after a reload", async ({
    page,
  }) => {
    // Given Crane Control's details
    const details = await projectDetails(page, "Crane Control");
    const name = details.getByRole("button", {
      name: "quay-layout.png",
      exact: true,
    });

    // When the image's name is selected
    await name.click();

    // Then its preview shows the picture beside the details
    const preview = page.getByRole("region", { name: "quay-layout.png" });
    const picture = preview.getByRole("img", { name: "quay-layout.png" });
    await expect(picture).toBeVisible();
    await expect
      .poll(() =>
        picture.evaluate(
          (image: { naturalWidth: number }) => image.naturalWidth,
        ),
      )
      .toBeGreaterThan(1);
    await expect(details).toBeVisible();

    // And it opens again after a reload
    await page.reload();
    const reopened = page.getByRole("region", { name: "quay-layout.png" });
    await expect(
      reopened.getByRole("img", { name: "quay-layout.png" }),
    ).toBeVisible();

    // And Esc closes it, with focus back on the image's name
    await reopened.getByRole("heading", { name: "quay-layout.png" }).focus();
    await page.keyboard.press("Escape");
    await expect(reopened).toHaveCount(0);
    await expect(name).toBeFocused();
  });

  test("draws each page of a seeded PDF beside a project's details", async ({
    page,
  }) => {
    // Given Crane Control's details, noting any of the page's files refused
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.status() >= 400) {
        refused.push(`${String(response.status())} ${response.url()}`);
      }
    });
    const details = await projectDetails(page, "Crane Control");

    // When the PDF's name is selected
    await details
      .getByRole("button", { name: "crane-inspection.pdf", exact: true })
      .click();

    // Then its preview draws the first page, and the second once scrolled to, or the failure
    // names the files refused
    const preview = page.getByRole("region", { name: "crane-inspection.pdf" });
    const first = preview.getByRole("img", { name: "Page 1 of 2" });
    const notDrawn = () =>
      `The PDF wasn't drawn. Files refused: ${refused.join("; ") || "none"}`;
    await expect(first.or(preview.getByRole("alert")))
      .toBeVisible()
      .catch((error: unknown) => {
        throw new Error(notDrawn(), { cause: error });
      });
    expect(await preview.getByRole("alert").count(), notDrawn()).toBe(0);
    await expect(first).toBeVisible();
    await expect.poll(() => inked(first)).toBe(true);
    const second = preview.getByRole("img", { name: "Page 2 of 2" });
    await second.scrollIntoViewIfNeeded();
    await expect.poll(() => inked(second)).toBe(true);

    // And the second page's scan, a block of black its words alone don't make
    await expect.poll(() => darkShare(second)).toBeGreaterThan(0.02);
    await expect(details).toBeVisible();
  });
});
