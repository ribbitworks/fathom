// SPDX-License-Identifier: Apache-2.0

// UI tests of the frozen columns' edge: scrolled sideways, its shadow runs down the header as well as
// the rows, so a column's name slides under it as its cells do.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1440, height: 800 },
});

// How dark the page is drawn at a point, from 0 for white to 255 for black, read from a screenshot
// of that one pixel, since a shadow is a gradient no style gives as a colour.
async function darkness(page: Page, x: number, y: number) {
  const shot = await page.screenshot({
    clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 },
  });
  return page.evaluate<number>(`(async () => {
    const image = new Image();
    image.src = "data:image/png;base64,${shot.toString("base64")}";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return 255 - (red + green + blue) / 3;
  })()`);
}

for (const path of ["/capacity", "/people"]) {
  test(`shades ${path}'s header beside the frozen columns once scrolled sideways`, async ({
    page,
  }) => {
    // Given the table scrolled sideways under its frozen columns
    await page.goto(path);
    const grid = page.getByRole("grid").first();
    await expect(grid).toBeVisible();
    await page.evaluate(
      `document.querySelector('[role="grid"]').parentElement.scrollLeft = 300`,
    );

    // Then the edge runs the header's whole height, and the header is shaded just past the edge, as
    // against further along
    const { edge, headerFoot, header, edgeOverHeader } = await page.evaluate<{
      edge: number;
      headerFoot: number;
      header: number;
      edgeOverHeader: number;
    }>(`(() => {
      const edge = document.querySelector('[class*="frozenEdge"]');
      const header = document.querySelector('[role="grid"] thead').getBoundingClientRect();
      return {
        edge: edge.getBoundingClientRect().left,
        headerFoot: header.bottom,
        header: header.height,
        edgeOverHeader: Number.parseFloat(getComputedStyle(edge, "::before").height),
      };
    })()`);
    expect(edgeOverHeader).toBeCloseTo(header, 0);
    await expect
      .poll(async () => {
        const y = headerFoot - 4;
        return (
          (await darkness(page, edge + 2, y)) -
          (await darkness(page, edge + 24, y))
        );
      })
      .toBeGreaterThan(5);
  });
}
