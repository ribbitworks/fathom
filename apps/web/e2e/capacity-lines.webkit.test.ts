// SPDX-License-Identifier: Apache-2.0

// UI tests, in Safari's engine too, of a line in a Capacity month with a box after its work's name:
// the box keeps all its width while the name shortens, and the percentage sits on the name's baseline.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringDirector"),
  viewport: { width: 1440, height: 900 },
});

const boxedName = '[class*="_boxedName_"]';

// The first boxed line's box, as wide as it is drawn and as its words need, and where the name's
// words and the percentage sit.
const firstBoxedLine = `(() => {
  const name = document.querySelector('${boxedName}');
  const box = [...name.parentElement.children].find((each) => each !== name);
  const share = name.parentElement.parentElement.lastElementChild;
  const footOf = (element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().bottom;
  };
  const given = box.getBoundingClientRect().width;
  box.style.flex = "none";
  const needed = box.getBoundingClientRect().width;
  box.style.flex = "";
  return {
    given,
    needed,
    nameFoot: footOf(name.querySelector("button") ?? name),
    shareFoot: footOf(share),
  };
})()`;

interface Line {
  given: number;
  needed: number;
  nameFoot: number;
  shareFoot: number;
}

// A name far longer than its room, where the box's share of the shrinking was widest.
const lengthenNames = (page: Page) =>
  page.evaluate(`(() => {
    for (const name of document.querySelectorAll('${boxedName}')) {
      const words = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      for (let text = words.nextNode(); text !== null; text = words.nextNode()) {
        if (text.textContent.trim().length > 3) {
          text.textContent = text.textContent.repeat(8);
          break;
        }
      }
    }
  })()`);

test("keeps a Left box all its width while the work's name before it shortens", async ({
  page,
}) => {
  // Given someone who has left, with work in a month after it, beside a long name
  await page.goto(`/capacity?search=${encodeURIComponent("제윤진")}`);
  await expect(page.locator(boxedName).first()).toBeVisible();
  await lengthenNames(page);

  // When its line is measured
  const line = await page.evaluate<Line>(firstBoxedLine);

  // Then the box is not a sliver narrower than its words need, which Safari draws as "L…"
  expect(line.given).toBe(line.needed);
});

test("sets a line's percentage on its name's baseline, though a box makes the line taller", async ({
  page,
}) => {
  // Given work outside someone's employment, a box after its name
  await page.goto("/capacity?search=Chatura");
  await expect(page.locator(boxedName).first()).toBeVisible();

  // When its line is measured
  const line = await page.evaluate<Line>(firstBoxedLine);

  // Then the percentage's words sit on the same line as the name's
  expect(Math.abs(line.shareFoot - line.nameFoot)).toBeLessThan(1);
});
