// SPDX-License-Identifier: Apache-2.0

// UI tests of a month's lines edited in their cell on Capacity: shares, work and people changed;
// people taken off outside a feature's span, and work after someone leaves; and past months left
// read only.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The account's unpublished changes before each test, so only the test's own are discarded after it.
let noted = new Set<string>();

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

async function openTab(
  page: Page,
  mode: "people" | "features",
  view: "" | "&warnings=shown" = "",
) {
  await page.goto(`/capacity?mode=${mode}${view}`);
  noted = await unpublishedKeys(page);
  const grid = page.getByRole("grid", {
    name: mode === "people" ? "Allocations by month" : "Features by month",
  });
  await expect(grid).toBeVisible();
  return grid;
}

const saving = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/allocations/change-sets"),
  );

test("changes a share and adds work in a person's month, saving both together", async ({
  page,
}) => {
  // Given the pencil of a person's month, pointed at, which names the month
  const grid = await openTab(page, "people");
  const row = grid.getByRole("row").nth(2);
  await row.locator("td[data-opens]").nth(2).hover();
  const pencil = grid.getByRole("button", { name: /^Change / });
  await expect(pencil).toHaveCount(1);
  const name = String(await pencil.getAttribute("aria-label")).slice(
    "Change ".length,
  );

  // When it's selected, a new share is typed on the first line, and work is found in the empty line
  await pencil.click();
  const editor = page.getByRole("group", { name });
  const empty = editor.getByRole("combobox");
  await expect(empty).toBeFocused();
  const lines = editor.getByRole("listbox").first().getByRole("option");
  const share = (await lines.first().textContent())?.endsWith("50%")
    ? "75%"
    : "50%";
  await page.keyboard.press(share.charAt(0));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Data Retention");
  await expect(
    editor.getByRole("option", { name: /^Data Retention Controls/ }),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("2");

  // Then the lines show both
  await expect(lines.first()).toContainText(share);
  await expect(lines.last()).toContainText("Data Retention Controls");
  await expect(lines.last()).toContainText("25%");

  // And Enter saves them in one change set, closing the editor
  const saved = saving(page);
  await page.keyboard.press("Enter");
  const response = await saved;
  expect(response.ok()).toBe(true);
  const sent = response.request().postDataJSON() as { changes: unknown[] };
  expect(sent.changes).toHaveLength(2);
  await expect(editor).toHaveCount(0);
});

test("adds a person to a feature's month, finding them by name with their month's total", async ({
  page,
}) => {
  // Given a feature's month, opened with Enter
  const grid = await openTab(page, "features");
  const cell = grid.locator("td[data-opens]").nth(2);
  await cell.click();
  await page.keyboard.press("Enter");
  const editor = page.getByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/ });
  await expect(editor.getByRole("combobox")).toBeFocused();

  // When a name is typed
  await page.keyboard.type("a");

  // Then each person found names their month's total
  const found = editor.getByRole("listbox").last().getByRole("option").first();
  await expect(found).toContainText(/(allocated|Not allocated) in /);

  // And Enter adds them at 100%, and Enter again saves
  await page.keyboard.press("Enter");
  await expect(
    editor.getByRole("listbox").first().getByRole("option").last(),
  ).toContainText("100%");
  const saved = saving(page);
  await page.keyboard.press("Enter");
  expect((await saved).ok()).toBe(true);
});

test("takes people off a feature in a month outside its span, from the keyboard", async ({
  page,
}) => {
  // Given a shaded month with people in it, after the feature's last, with its tip
  const ended = /^Ended: last month [A-Z][a-z]{2} \d{4}$/;
  const grid = await openTab(page, "features");
  const cell = grid
    .locator("td[data-opens][data-shaded]")
    .filter({ hasText: /%.*Ended/ })
    .first();
  await cell.click();
  await expect(cell).toHaveAttribute("data-tip", ended);
  await expect(page.getByRole("tooltip", { name: ended })).toBeVisible();

  // When each person is taken off with Delete, and the arrow goes on to the next
  await page.keyboard.press("Enter");
  const editor = page.getByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/ });
  await expect(editor.getByRole("combobox")).toBeFocused();
  const lines = editor.getByRole("listbox").first().getByRole("option");
  const people = await lines.count();
  for (let line = 0; line < people; line += 1) {
    await page.keyboard.press("Delete");
    await page.keyboard.press("ArrowDown");
  }
  await expect(lines.filter({ hasText: "Ends" })).toHaveCount(people);

  // Then Enter saves them all off in one change set
  const saved = saving(page);
  await page.keyboard.press("Enter");
  const response = await saved;
  expect(response.ok()).toBe(true);
  const sent = response.request().postDataJSON() as {
    changes: { percentage: number | null }[];
  };
  expect(sent.changes.map(({ percentage }) => percentage)).toEqual(
    Array.from({ length: people }, () => null),
  );
  await expect(editor).toHaveCount(0);
});

test("takes work off someone in a month after they leave, where nothing else can change", async ({
  page,
}) => {
  // Given a shaded month with work marked Left, under Warnings
  const grid = await openTab(page, "people", "&warnings=shown");
  const cell = grid
    .locator("td[data-opens][data-shaded]")
    .filter({ hasText: /Left/ })
    .first();
  await cell.click();
  await page.keyboard.press("Enter");
  const editor = page.getByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/ });
  const empty = editor.getByPlaceholder("Not employed this month");
  await expect(empty).toBeFocused();
  const line = editor.getByRole("option").first();
  const before = await line.textContent();

  // When a share and a name are typed, then nothing changes and nothing is found
  await page.keyboard.type("1offline");
  await expect(line).toHaveText(String(before));
  await expect(empty).toHaveValue("");
  await expect(editor.getByRole("listbox", { name: "Choices" })).toBeEmpty();

  // And Delete, then Enter, takes the line off
  await page.keyboard.press("Delete");
  await expect(line).toContainText("Ends");
  const saved = saving(page);
  await page.keyboard.press("Enter");
  const response = await saved;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({
    changes: [{ percentage: null }],
  });
  await expect(editor).toHaveCount(0);
});

test("keeps a past month read only, saying why", async ({ page }) => {
  // Given the month before the current one on People
  const grid = await openTab(page, "people");
  const current = Number(
    await grid.locator('th[aria-current="date"]').getAttribute("aria-colindex"),
  );
  const past = grid
    .getByRole("row")
    .nth(2)
    .locator(`td[aria-colindex="${String(current - 1)}"]`);

  // Then it's read only, with its reason as its tip, and Enter opens nothing
  await expect(past).toHaveAttribute("aria-readonly", "true");
  await expect(past).toHaveAttribute(
    "data-tip",
    "Past months can't be changed",
  );
  await past.click();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/ }),
  ).toHaveCount(0);
});
