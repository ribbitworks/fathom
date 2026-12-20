// SPDX-License-Identifier: Apache-2.0

// UI tests, in Safari's engine too, of a line in a Capacity month with a box after its work's name:
// the box keeps all its width while the name shortens, with a pixel to spare for its words.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringDirector"),
  viewport: { width: 1440, height: 900 },
});

const boxedName = '[class*="_boxedName_"]';

// The first boxed line's box, as wide as it is drawn and as its words need, and its words' width,
// drawn and needed, once the box is half a pixel narrower than it needs.
const firstBoxedLine = `(() => {
  const name = document.querySelector('${boxedName}');
  const box = [...name.parentElement.children].find((each) => each !== name);
  const words = box.lastElementChild;
  const given = box.getBoundingClientRect().width;
  box.style.flex = "none";
  const needed = box.getBoundingClientRect().width;
  box.style.maxWidth = String(needed - 0.5) + "px";
  const squeezed = words.getBoundingClientRect().width;
  words.style.flex = "none";
  const wordsNeed = words.getBoundingClientRect().width;
  words.style.flex = "";
  box.style.flex = "";
  box.style.maxWidth = "";
  return { given, needed, squeezed, wordsNeed };
})()`;

interface Line {
  given: number;
  needed: number;
  squeezed: number;
  wordsNeed: number;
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

  // Then the box is not a sliver narrower than it needs, and a box half a pixel narrower still
  // leaves its words all their width, which Safari would draw short of as "L…"
  expect(line.given).toBe(line.needed);
  expect(line.squeezed).toBe(line.wordsNeed);
});
