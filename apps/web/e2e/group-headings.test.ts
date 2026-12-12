// SPDX-License-Identifier: Apache-2.0

// UI tests of a table's group headings: on a narrow window, each heading's facts move onto a second
// line within the table's visible width, nothing in them past its edge.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

for (const width of [760, 390]) {
  test(`keeps each group heading whole within the table's width at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Allocations grouped by what each person is allocated to, on a narrow window
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/capacity?mode=allocations");
    const grid = page.getByRole("grid", { name: "Allocations by month" });
    await expect(grid).toBeVisible();
    await page.getByRole("button", { name: /^Group by/u }).click();
    await page.getByRole("menuitem", { name: /Allocated to/u }).click();
    const auditExport = grid
      .getByRole("rowheader")
      .filter({ hasText: "Audit Export" });
    await expect(auditExport.getByText(/Remaining/u)).toBeVisible();

    // When each heading drawn is measured
    const measured = await page.evaluate(`(() => {
      const table = document.querySelector("[role=grid][aria-label='Allocations by month']");
      const edge = table?.closest("[class*=tableScroll]")?.getBoundingClientRect().right ?? 0;
      const labels = [...(table?.querySelectorAll("th[scope=row] > span") ?? [])];
      const past = labels.flatMap((label) => {
        const labelEdge = label.getBoundingClientRect().right;
        const parts = [...label.querySelectorAll("*")].filter((part) => part.getBoundingClientRect().width > 1);
        return labelEdge > edge || parts.some((part) => part.getBoundingClientRect().right > labelEdge)
          ? [label.textContent]
          : [];
      });
      const [name, facts] = [
        ...(labels.find((label) => label.textContent.startsWith("Audit Export"))?.firstElementChild?.children ?? []),
      ].map((part) => part.getBoundingClientRect());
      return {
        headingsMeasured: labels.length > 1,
        past,
        factsUnderName: name !== undefined && facts !== undefined && facts.top >= name.bottom - 1,
      };
    })()`);

    // Then none reaches past the table's edge, nor past its own, and the facts are under the name
    expect(measured).toEqual({
      headingsMeasured: true,
      past: [],
      factsUnderName: true,
    });
  });
}
