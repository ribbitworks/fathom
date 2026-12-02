// SPDX-License-Identifier: Apache-2.0

// UI tests of Capacity's month grids, which draw only the rows in view: the keyboard reaching rows
// not yet drawn, the corners and a row's ends, coming back after scrolling away, the pencil
// following focus, and the row and column numbers screen readers hear.

import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The cell with focus, by the browser's own layout, read as numbers: the UI tests compile without
// the browser's types.
interface Focused {
  row: number;
  column: number;
  // Wholly within the box, below the header and above the total at the foot.
  inView: boolean;
  // Wholly to the right of the frozen Person cell beside it, or that cell itself.
  clearOfPerson: boolean;
  // The row's Person cell at the box's left edge, as frozen.
  personFrozen: boolean;
}

const focused = (page: Page) =>
  page.evaluate<Focused>(`(() => {
    const cell = document.activeElement;
    const row = cell.closest("tr");
    const table = cell.closest("table");
    const box = table.parentElement.getBoundingClientRect();
    const top = table.querySelector("thead").getBoundingClientRect().bottom;
    const foot = table.querySelector("tfoot");
    const bottom = foot === null ? box.bottom : foot.getBoundingClientRect().top;
    const at = cell.getBoundingClientRect();
    const person = row.querySelector("td").getBoundingClientRect();
    return {
      row: Number(row.getAttribute("aria-rowindex")),
      column: Number(cell.getAttribute("aria-colindex")),
      inView: at.top >= top - 1 && at.bottom <= bottom + 1 && at.left >= box.left - 1 &&
        at.right <= box.right + 1,
      clearOfPerson: row.querySelector("td") === cell || at.left >= person.right - 1,
      personFrozen: Math.abs(person.left - box.left) <= 2,
    };
  })()`);

const grid = (page: Page) =>
  page.getByRole("grid", { name: "Allocations by month" });

const countOf = async (locator: Locator, name: string) =>
  Number(await locator.getAttribute(name));

// The Allocations grid, with focus on its first cell.
async function fromFirstCell(page: Page) {
  await page.goto("/capacity?mode=allocations");
  const first = grid(page).locator('tr[aria-rowindex="2"] td').first();
  await first.click();
  await expect(first).toBeFocused();
}

// Presses a key, waiting for focus to reach the row and column it moves to.
async function pressTo(page: Page, key: string, row: number, column: number) {
  await page.keyboard.press(key);
  await expect
    .poll(async () => {
      const { row: rowNow, column: columnNow } = await focused(page);
      return [rowNow, columnNow];
    })
    .toEqual([row, column]);
}

test("draws fewer cells than the grid's rows and months", async ({ page }) => {
  await page.goto("/capacity?mode=allocations");
  await expect(grid(page)).toBeVisible();
  // Its header and total at the foot aside, and its Person column and row actions.
  const rows = (await countOf(grid(page), "aria-rowcount")) - 2;
  const months = (await countOf(grid(page), "aria-colcount")) - 2;
  const cells = await grid(page).locator("td[role=gridcell]").count();
  expect(rows).toBeGreaterThan(40);
  expect(cells).toBeLessThan(rows * months);
});

test("moves down forty rows with ArrowDown, to rows drawn as they come into view", async ({
  page,
}) => {
  await fromFirstCell(page);
  for (let row = 3; row <= 42; row += 1) {
    await pressTo(page, "ArrowDown", row, 1);
  }
  const reached = await focused(page);
  expect(reached.inView).toBe(true);
  // The fortieth person after the first, by the row index assistive technology hears.
  await expect(
    grid(page).locator('tr[aria-rowindex="42"] td').first(),
  ).toBeFocused();
});

test("goes to the last cell with Ctrl+End and back to the first with Ctrl+Home", async ({
  page,
}) => {
  await fromFirstCell(page);
  const rows = await countOf(grid(page), "aria-rowcount");
  const columns = await countOf(grid(page), "aria-colcount");
  // The last person's row comes before the total at the foot, and the last month before the row
  // actions.
  await pressTo(page, "Control+End", rows - 1, columns - 1);
  expect((await focused(page)).inView).toBe(true);
  await pressTo(page, "Control+Home", 2, 1);
  expect((await focused(page)).inView).toBe(true);
});

test("goes to the last cell with Ctrl+End from far down the grid, its last row in view", async ({
  page,
}) => {
  // Given the first cell, then sixty-six rows down by ArrowDown, each press once focus has moved
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fromFirstCell(page);
  for (let row = 3; row <= 68; row += 1) {
    await pressTo(page, "ArrowDown", row, 1);
  }
  // When Ctrl+End is pressed
  const rows = await countOf(grid(page), "aria-rowcount");
  const columns = await countOf(grid(page), "aria-colcount");
  await page.keyboard.press("Control+End");
  // Then the last person's last month has focus, wholly in view, and nothing failed
  await expect
    .poll(async () => {
      const { row, column } = await focused(page);
      return [row, column];
    })
    .toEqual([rows - 1, columns - 1]);
  await expect.poll(async () => (await focused(page)).inView).toBe(true);
  expect(errors).toEqual([]);
});

test("goes to a row's last month with End and back with Home, the Person column frozen", async ({
  page,
}) => {
  await fromFirstCell(page);
  const columns = await countOf(grid(page), "aria-colcount");
  await pressTo(page, "End", 2, columns - 1);
  const atEnd = await focused(page);
  expect(atEnd).toMatchObject({
    inView: true,
    clearOfPerson: true,
    personFrozen: true,
  });
  await pressTo(page, "Home", 2, 1);
  expect((await focused(page)).inView).toBe(true);
});

test("comes back to the cell last selected after the grid is scrolled away from it", async ({
  page,
}) => {
  // Given the first cell selected, and focus moved out of the grid before it
  await fromFirstCell(page);
  await page.keyboard.press("Shift+Tab");
  await expect(grid(page).locator("td:focus")).toHaveCount(0);
  // When the grid is scrolled to its end, and Tab goes back into it
  await page.evaluate(`(() => {
    const box = document.querySelector('[role="grid"]').parentElement;
    box.scrollTop = box.scrollHeight;
  })()`);
  const last = (await countOf(grid(page), "aria-rowcount")) - 1;
  await expect(
    grid(page).locator(`tr[aria-rowindex="${String(last)}"]`),
  ).toHaveCount(1);
  await page.keyboard.press("Tab");
  // Then the first cell has focus again, scrolled back into view
  await expect(
    grid(page).locator('tr[aria-rowindex="2"] td').first(),
  ).toBeFocused();
  await expect.poll(async () => (await focused(page)).inView).toBe(true);
});

test("draws the pencil in the month cell with focus, following it", async ({
  page,
}) => {
  // Given focus on a month the reader may allocate from, above another, with the pointer away from
  // the grid
  await page.goto("/capacity?mode=allocations");
  await expect(grid(page).locator("td[data-opens]").first()).toBeVisible();
  const [row, column] = await page.evaluate<[number, number]>(`(() => {
    const opens = new Set([...document.querySelectorAll("td[data-opens]")].map((cell) =>
      cell.getAttribute("data-opens")));
    const [row, column] = [...opens].map((place) => place.split(" ").map(Number))
      .find(([row, column]) => opens.has(String(row + 1) + " " + String(column)));
    return [row, column];
  })()`);
  const cellAt = (at: number) =>
    grid(page).locator(`td[data-opens="${String(at)} ${String(column)}"]`);
  await cellAt(row).click();
  await page.mouse.move(0, 0);
  const pencil = grid(page).getByRole("button", {
    name: /^New allocation for .* from /,
  });
  // Then the grid's one pencil is in it
  await expect(pencil).toHaveCount(1);
  await expect(cellAt(row).getByRole("button")).toHaveCount(1);
  // And moving down a row moves the pencil with focus
  await page.keyboard.press("ArrowDown");
  await expect(cellAt(row + 1)).toBeFocused();
  await expect(pencil).toHaveCount(1);
  await expect(cellAt(row + 1).getByRole("button")).toHaveCount(1);
});

// The row indices of the rows drawn, header to foot, with null where a spacer stands for rows not
// drawn. Live rows, which assistive technology doesn't hear, are left out.
const drawnRowIndices = (page: Page) =>
  page.evaluate<(number | null)[]>(`(() => {
    const table = document.querySelector('main [role="grid"]');
    return [...table.querySelectorAll("tr")]
      .filter((row) => row.getAttribute("aria-hidden") !== "true" || row.hasAttribute("data-gap"))
      .map((row) => row.hasAttribute("data-gap") ? null : Number(row.getAttribute("aria-rowindex")));
  })()`);

// The focused cell's aria-colindex, and its place among the cells of its row that are heard.
const focusedColumn = (page: Page) =>
  page.evaluate<[number, number]>(`(() => {
    const cell = document.activeElement;
    const heard = [...cell.closest("tr").children].filter(
      (one) => one.getAttribute("aria-hidden") !== "true",
    );
    return [Number(cell.getAttribute("aria-colindex")), heard.indexOf(cell) + 1];
  })()`);

// The rows drawn are numbered from the header, one more each within a run of rows drawn, and more
// than one more past a spacer; a foot row, where drawn, is numbered as the grid counts its rows.
async function expectRowsNumbered(page: Page, rowCount: number) {
  const indices = await drawnRowIndices(page);
  expect(indices[0]).toBe(1);
  let last = 0;
  let spacer = false;
  for (const index of indices) {
    if (index === null) {
      spacer = true;
      continue;
    }
    if (spacer) expect(index).toBeGreaterThan(last + 1);
    else expect(index).toBe(last + 1);
    last = index;
    spacer = false;
  }
  expect(last).toBeLessThanOrEqual(rowCount);
  const foot = page.locator('main [role="grid"] tfoot tr');
  if ((await foot.count()) > 0) {
    expect(Number(await foot.getAttribute("aria-rowindex"))).toBe(rowCount);
  }
  return last;
}

for (const { tab, name } of [
  { tab: "Allocations", name: "Allocations by month" },
  { tab: "Feature teams", name: "Feature teams by month" },
]) {
  test(`numbers the rows drawn on ${tab} as screen readers hear them, scrolled anywhere`, async ({
    page,
  }) => {
    // Given the grid, with focus on its first cell
    await page.goto("/capacity");
    await page.getByRole("tab", { name: tab }).click();
    const grid = page.getByRole("grid", { name });
    const first = grid.locator('tr[aria-rowindex="2"] td').first();
    await first.click();
    await expect(first).toBeFocused();
    const rowCount = await countOf(grid, "aria-rowcount");
    await expectRowsNumbered(page, rowCount);

    // When focus moves past the first screenful, and to the row's last month
    for (let row = 3; row <= 27; row += 1) {
      await pressTo(page, "ArrowDown", row, 1);
    }
    // The last month, before any row actions.
    const lastMonth =
      (await countOf(grid, "aria-colcount")) -
      (await grid.getByRole("columnheader", { name: "Actions" }).count());
    await pressTo(page, "End", 27, lastMonth);
    // Then the rows drawn are numbered in order, and the focused cell by its column
    await expectRowsNumbered(page, rowCount);
    const [heard, place] = await focusedColumn(page);
    expect(heard).toBe(place);

    // And at the grid's end, the last row is numbered as the grid counts its rows
    await page.keyboard.press("Control+End");
    await expect
      .poll(async () => (await focused(page)).row)
      .toBeGreaterThan(rowCount - 3);
    expect(await expectRowsNumbered(page, rowCount)).toBe(rowCount);
    const [heardAtEnd, placeAtEnd] = await focusedColumn(page);
    expect(heardAtEnd).toBe(placeAtEnd);
  });
}
