// SPDX-License-Identifier: Apache-2.0

// UI tests of how a table's row is drawn around its values: its refusal in line with its name, its
// buttons level with the name, a drafted row's one tint across every cell, and a month's lines in
// line with each other, drafted or not, and with their total.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

interface RefusedRow {
  nameStart: number;
  refusalStart: number;
  lineCentre: number;
}

// Where the name and the refusal in the refused row's first cell start across the page, rather than
// where their boxes do, which may be set in, and the centre of the cell's first line.
const refusedRow = (page: Page, name: string) =>
  page.evaluate<RefusedRow>(`(() => {
    const refusal = document.querySelector('[role="alert"]');
    const cell = refusal.closest("td");
    const wordsStart = (words) => {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if (node.textContent.includes(words)) {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect().left;
        }
      }
      throw new Error("No words " + words);
    };
    const style = getComputedStyle(cell);
    return {
      nameStart: wordsStart(${JSON.stringify(name)}),
      refusalStart: wordsStart(refusal.textContent),
      lineCentre: cell.getBoundingClientRect().top + parseFloat(style.paddingTop) +
        parseFloat(style.lineHeight) / 2,
    };
  })()`);

test("lines a row's refusal up with the name above it, the row's buttons level with the name", async ({
  page,
}) => {
  // Given Features, with a Needed by that can't be a month typed into a feature's row
  await page.goto("/features");
  const row = page.getByRole("row").filter({ hasText: "Barcode Scanning" });
  await row.locator("[role=gridcell][id$='-neededBy']").click();
  await page.keyboard.type("203013");
  await expect(row.getByRole("textbox", { name: "Needed by" })).toHaveValue(
    "2030-13",
  );

  // When it is saved
  await page.keyboard.press("Enter");

  // Then the refusal under the row starts where the feature's name does
  await expect(row.getByRole("alert")).toHaveText(
    "Type a month for Needed by, such as 2027-03",
  );
  const actionsOver = row
    .locator("td")
    .first()
    .getByRole("button", { name: "Actions for Barcode Scanning" })
    .locator("..");
  const { nameStart, refusalStart, lineCentre } = await refusedRow(
    page,
    "Barcode Scanning",
  );
  expect(refusalStart).toBeCloseTo(nameStart, 0);

  // And its words keep the width they have with the pointer elsewhere, so they never wrap again
  const refusalWidth = async () =>
    (await row.getByRole("alert").boundingBox())?.width;
  await page.mouse.move(0, 0);
  await expect(actionsOver).toHaveCSS("opacity", "0");
  const alone = await refusalWidth();
  await row.hover();
  await expect(actionsOver).toHaveCSS("opacity", "1");
  expect(await refusalWidth()).toBe(alone);

  // And the buttons over the name stay level with it, not centred in the taller row
  const controls = await row
    .getByRole("button", { name: "Actions for Barcode Scanning" })
    .first()
    .boundingBox();
  expect(controls).not.toBeNull();
  expect((controls?.y ?? 0) + (controls?.height ?? 0) / 2).toBeCloseTo(
    lineCentre,
    0,
  );

  await page.keyboard.press("Escape");
});

test("puts a row's ⋯ at its end level with the ⋯ over its name", async ({
  page,
}) => {
  // Given Features, pointing at a feature's row
  await page.goto("/features");
  const row = page.getByRole("row").filter({ hasText: "Barcode Scanning" });
  await row.hover();

  // Then its two ⋯ share one centre line
  const actions = row.getByRole("button", {
    name: "Actions for Barcode Scanning",
  });
  const centre = async (button: typeof actions) => {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    return (box?.y ?? 0) + (box?.height ?? 0) / 2;
  };
  expect(await centre(actions.last())).toBeCloseTo(
    await centre(actions.first()),
    0,
  );
});

test("strikes a link through in a removed row and a removed column", async ({
  page,
}) => {
  // Given someone on People whose Next change is a link, then someone a draft removes
  const nextChange = page.locator('td[id$="-nextChange"]').first();
  const link = nextChange.getByRole("button");
  await page.goto("/people?search=Adrien Denis");
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  const drawn = await page.evaluate<string>(
    `document.querySelector('td[id$="-nextChange"] button').outerHTML`,
  );
  await page.goto("/people?search=Salvador Quiñones");
  await expect(nextChange).toHaveCSS("text-decoration-line", "line-through");

  // When the removed row holds that link, as no seeded one does
  await page.evaluate(
    `document.querySelector('td[id$="-nextChange"]')
      .insertAdjacentHTML("beforeend", ${JSON.stringify(drawn)})`,
  );

  // Then the link is struck through too, still underlined
  const struckLines = "underline line-through";
  await expect(link).toHaveCSS("text-decoration-line", struckLines);

  // And so is one in a column a draft removes, in a row that stays
  await page.goto("/people?search=Adrien Denis");
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await page.evaluate(
    `document.querySelector('td[class*="removedColumn"]')
      .insertAdjacentHTML("beforeend", ${JSON.stringify(drawn)})`,
  );
  await expect(
    page.locator('td[class*="removedColumn"]').first().getByRole("button"),
  ).toHaveCSS("text-decoration-line", struckLines);
});

// How far a refusal's words reach past the right of the cell holding them, in pixels.
const refusalOverrun = (page: Page) =>
  page.evaluate<number>(`(() => {
    const refusal = document.querySelector('[role="alert"]');
    const range = document.createRange();
    range.selectNodeContents(refusal);
    const words = [...range.getClientRects()].map(({ right }) => right);
    return Math.max(...words) - refusal.closest("td").getBoundingClientRect().right;
  })()`);

for (const width of [1440, 760]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`wraps a row's refusal within its cell, at ${String(width)} px in the ${colorScheme} scheme`, async ({
      page,
    }) => {
      // Given Features at this width, with a Needed by that can't be a month typed into a row
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/features");
      const row = page.getByRole("row").filter({ hasText: "Barcode Scanning" });
      await row.locator("[role=gridcell][id$='-neededBy']").click();
      await page.keyboard.type("203013");

      // When it is saved
      await page.keyboard.press("Enter");

      // Then the refusal's words stay inside the row's first cell, wrapping as they need
      await expect(row.getByRole("alert")).toHaveText(
        "Type a month for Needed by, such as 2027-03",
      );
      expect(await refusalOverrun(page)).toBeLessThanOrEqual(0);

      await page.keyboard.press("Escape");
    });
  }
}

// The background of every cell scrolling with each of a person's rows, the draft's and the Live
// row under it, which also crosses the drafted columns.
const rowGrounds = (page: Page, name: string) =>
  page.evaluate<string[][]>(`(() => {
    const rows = [...document.querySelectorAll("tr[class*='draftRow'], tr[class*='LiveRow']")]
      .filter((row) => row.textContent.includes(${JSON.stringify(name)}));
    return rows.map((row) =>
      [...row.querySelectorAll("[role=gridcell]:not([class*='frozen'])")].map(
        (cell) => getComputedStyle(cell).backgroundColor,
      ),
    );
  })()`);

test("tints a drafted row and its Live row alike in every cell, the drafted columns' included, in the dark scheme", async ({
  page,
}) => {
  // Given People in the dark scheme, where the seeded drafted person's rows cross drafted columns
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/people");
  // Found by searching, as only the rows in view are drawn
  await page.getByRole("textbox", { name: "Search people" }).fill("西尾 亮");
  const draftRow = page
    .locator("tr[class*='draftRow']")
    .filter({ hasText: "西尾 亮" });
  await draftRow.scrollIntoViewIfNeeded();
  await expect(draftRow).toBeVisible();

  // Then every cell scrolling with either row lets the row's one tint show, laying none of its own
  const grounds = await rowGrounds(page, "西尾 亮");
  expect(grounds).toHaveLength(2);
  expect(new Set(grounds.flat())).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
});

// What a line's measure needs of the page's elements, as the browser gives them.
interface Drawn {
  getBoundingClientRect(): { left: number; right: number };
  nextElementSibling: Drawn | null;
  lastElementChild: Drawn | null;
  textContent: string | null;
  querySelector(selector: string): Drawn | null;
  querySelectorAll(selector: string): Iterable<Drawn>;
}

test("lines a drafted feature's colour up with the undrafted ones in a person's months", async ({
  page,
}) => {
  // Given Capacity's People, where Yara Habel's months from Jan 2027 have a draft of her allocation
  // to Usage Alerts and Dec 2026 has none
  await page.goto("/capacity");
  await page.getByRole("textbox", { name: "Search" }).fill("Yara Habel");
  const row = page.getByRole("row").filter({ hasText: "Under" }).first();
  await expect(row).toBeVisible();

  // Then every month's colour square sits the same way into its cell, drafted or not. The classes'
  // names are the style sheets' own, with a hash after them.
  const lines = await row.evaluate((element: Drawn) =>
    [...element.querySelectorAll("td")].flatMap((cell) =>
      [...cell.querySelectorAll("[class*='_line_']")].flatMap((line) => {
        const square = line.querySelector("[class*='_swatch_']");
        return square === null
          ? []
          : [
              {
                drafted: line.querySelector("[class*='_dotPlace_']") !== null,
                offset:
                  square.getBoundingClientRect().left -
                  cell.getBoundingClientRect().left,
              },
            ];
      }),
    ),
  );
  expect(lines.some(({ drafted }) => drafted)).toBe(true);
  expect(lines.some(({ drafted }) => !drafted)).toBe(true);
  expect(new Set(lines.map(({ offset }) => Math.round(offset))).size).toBe(1);
});

test("ends a drafted row's feature names where its live row's end", async ({
  page,
}) => {
  // Given Capacity's People, where Yara Habel's draft row has her live row under it
  await page.goto("/capacity");
  await page.getByRole("textbox", { name: "Search" }).fill("Yara Habel");
  const row = page.getByRole("row").filter({ hasText: "Under" }).first();
  await expect(row).toBeVisible();

  // Then in a month whose line reads the same in both rows, its name ends at the same place, its
  // dot taking none of the name's room
  const months = await row.evaluate((element: Drawn) =>
    [element, element.nextElementSibling].map((each) =>
      [...(each?.querySelectorAll("td") ?? [])].map((cell) => {
        const line = cell.querySelector("[class*='_line_']");
        const span = line?.querySelector("[class*='_name_']");
        const name = span?.querySelector("[class*='_opens_']") ?? span;
        return {
          words: line?.lastElementChild?.textContent ?? "",
          end:
            name === null || name === undefined
              ? undefined
              : name.getBoundingClientRect().right -
                cell.getBoundingClientRect().left,
        };
      }),
    ),
  );
  const [drafted = [], live = []] = months;
  const alike = drafted.flatMap((month, at) => {
    const beside = live.at(at);
    return month.end !== undefined &&
      beside?.end !== undefined &&
      month.words === beside.words
      ? [Math.abs(month.end - beside.end)]
      : [];
  });
  expect(alike.length).toBeGreaterThan(0);
  alike.forEach((apart) => {
    expect(apart).toBeLessThan(1);
  });
});

// Where each month's lines start in their cells, and where each total's words do under them.
const starts = `(() => {
  const within = (left, cell) => Math.round(left - cell.getBoundingClientRect().left);
  const lines = [...document.querySelectorAll("tbody [class*='_line_']")]
    .filter((line) => line.closest("td") !== null)
    .map((line) => within(line.getBoundingClientRect().left, line.closest("td")));
  const totals = [...document.querySelectorAll("tr")]
    .filter((row) => row.textContent.includes(TOTAL))
    .flatMap((row) => [...row.querySelectorAll("td")])
    .flatMap((cell) => {
      const words = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode();
      if (words === null) return [];
      const range = document.createRange();
      range.selectNodeContents(words);
      return [within(range.getBoundingClientRect().left, cell)];
    });
  return { lines: [...new Set(lines)], totals: [...new Set(totals)] };
})()`;

for (const { mode, grouping, total } of [
  { mode: "people", grouping: "None", total: "Organization, person-months" },
  { mode: "people", grouping: "Allocated to", total: "Allocated, all work" },
  { mode: "features", grouping: "None", total: "All work, people" },
  { mode: "features", grouping: "Feature team", total: "Total, people" },
]) {
  test(`starts each month's total where its lines do, on ${mode} grouped by ${grouping}`, async ({
    page,
  }) => {
    // Given a Capacity grid, grouped or not
    await page.goto(`/capacity?mode=${mode}`);
    await page.getByRole("button", { name: /^Group by/u }).click();
    await page.getByRole("menuitem", { name: grouping }).click();
    await expect(page.getByText(total).first()).toBeVisible();

    // Then its totals and its lines share one start
    const { lines, totals } = await page.evaluate<{
      lines: number[];
      totals: number[];
    }>(starts.replace("TOTAL", JSON.stringify(total)));
    expect(lines).toHaveLength(1);
    expect(totals).toEqual(lines);
  });
}
