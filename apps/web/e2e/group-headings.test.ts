// SPDX-License-Identifier: Apache-2.0

// UI tests of a table's group headings: on a narrow window, each heading's facts move onto a second
// line within the table's visible width, nothing in them past its edge.

import { expect, test } from "./test-fixtures.ts";
import type { Page } from "@playwright/test";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

const groupedByAllocatedTo = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/capacity?mode=allocations");
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  await page.getByRole("button", { name: /^Group by/u }).click();
  await page.getByRole("menuitem", { name: /Allocated to/u }).click();
  await expect(
    grid
      .getByRole("rowheader")
      .filter({ hasText: "Audit Export" })
      .getByText(/Remaining/u),
  ).toBeVisible();
};

test('spaces the "·" after a heading\'s count as those between its facts', async ({
  page,
}) => {
  // Given Allocations grouped by what each person is allocated to, on a wide window
  await groupedByAllocatedTo(page, 1440);

  // When the gaps before and between Audit Export's first facts are measured
  const gaps = await page.evaluate(`(() => {
    const label = [...document.querySelectorAll("[aria-label='Allocations by month'] th[scope=row] > span")]
      .find((one) => one.textContent.startsWith("Audit Export"));
    const name = label?.firstElementChild?.firstElementChild?.getBoundingClientRect();
    const [first, second] = [...(label?.querySelectorAll("[class*=recordGroupFact]:not([class*=recordGroupFacts])") ?? [])]
      .map((fact) => fact.getBoundingClientRect());
    return name === undefined || first === undefined || second === undefined
      ? undefined
      : { afterCount: Math.round(first.left - name.right), betweenFacts: Math.round(second.left - first.right) };
  })()`);

  // Then they are alike
  const { afterCount, betweenFacts } = gaps as {
    afterCount: number;
    betweenFacts: number;
  };
  expect(Math.abs(afterCount - betweenFacts)).toBeLessThanOrEqual(1);
});

for (const width of [760, 390]) {
  test(`keeps each group heading whole within the table's width at ${String(width)} pixels`, async ({
    page,
  }) => {
    // Given Allocations grouped by what each person is allocated to, on a narrow window
    await groupedByAllocatedTo(page, width);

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
