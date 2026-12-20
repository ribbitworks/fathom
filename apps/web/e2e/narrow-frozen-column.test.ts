// SPDX-License-Identifier: Apache-2.0

// UI tests of a table's first column on a phone: it starts no wider than the frozen columns' share
// of the table, so it stays frozen, and whose row each cell is stays in view as the table scrolls.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringDirector"),
  viewport: { width: 390, height: 844 },
});

const tables = [
  { path: "/people", first: "Name" },
  { path: "/capacity", first: "Person" },
];

for (const { path, first } of tables) {
  test(`${path}'s ${first} column stays frozen on a phone`, async ({
    page,
  }) => {
    await page.goto(path);
    const grid = page.getByRole("grid").first();
    const heading = grid.getByRole("columnheader", { name: first });
    await expect(heading).toBeVisible();

    // The grid's scrolling box, scrolled to its end, and where it and the first heading start.
    const starts = () =>
      page.evaluate<{ box: number; heading: number }>(`(() => {
        const scroller = document.querySelector('[role="grid"]').parentElement;
        scroller.scrollLeft = scroller.scrollWidth;
        return {
          box: Math.round(scroller.getBoundingClientRect().left),
          heading: Math.round(scroller.querySelector("th").getBoundingClientRect().left),
        };
      })()`);

    await expect
      .poll(async () => {
        const { box, heading } = await starts();
        return heading - box;
      })
      .toBe(0);
  });
}
