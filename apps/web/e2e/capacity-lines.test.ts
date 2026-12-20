// SPDX-License-Identifier: Apache-2.0

// UI tests of the lines in a Capacity month: one with a box after its name, such as Not started, keeps
// its percentage on the name's line.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1440, height: 900 },
});

test("sets a line's percentage on its name's baseline beside a box such as Not started", async ({
  page,
}) => {
  // Given Capacity, with a line whose name has a box after it
  await page.goto("/capacity");
  await expect(page.locator('[class*="boxedName"]').first()).toBeVisible();

  // Then the name's words and the percentage's end on one line
  const bottoms = await page.evaluate<{ name: number; share: number }>(`(() => {
    const line = [...document.querySelectorAll('[class*="_line_"]')].find((each) =>
      each.querySelector('[class*="boxedName"]'),
    );
    const bottom = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return [...range.getClientRects()].at(-1).bottom;
    };
    return {
      name: bottom(line.querySelector('[class*="boxedName"]')),
      share: bottom(line.lastElementChild),
    };
  })()`);
  expect(Math.abs(bottoms.name - bottoms.share)).toBeLessThan(0.5);
});
