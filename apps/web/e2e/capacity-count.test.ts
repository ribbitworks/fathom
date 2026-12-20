// SPDX-License-Identifier: Apache-2.0

// UI tests of Capacity's count: it keeps one width as the month it counts changes, so a month with
// shorter words never moves the table.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1280, height: 800 },
});

// The first month of each quarter, which choosing it counts.
const firstMonths = ["Jan", "Apr", "Jul", "Oct"];

test("keeps the table in place as the count's month changes", async ({
  page,
}) => {
  // Given Capacity, its count for this month
  await page.goto("/capacity");
  const grid = page.getByRole("grid").first();
  await expect(grid).toBeVisible();
  const count = page.getByRole("status").filter({ hasText: /: \d+ people/u });
  const top = async () => Math.round((await grid.boundingBox())?.y ?? 0);
  const opened = await top();
  let words = (await count.textContent()) ?? "";

  // When each quarter is chosen, its first month counted
  const quarters = page.getByRole("toolbar", { name: "Quarters" });
  for (const quarter of await quarters.getByRole("button").all()) {
    await quarter.click();
    const [quarterNumber, year] = ((await quarter.textContent()) ?? "")
      .slice(1)
      .split(" ");
    const month = `${firstMonths[Number(quarterNumber) - 1] ?? ""} ${year ?? ""}`;
    if (words.startsWith(month)) continue;
    await expect(count).not.toHaveText(words);
    words = (await count.textContent()) ?? "";

    // Then the table stays where it was
    expect(await top()).toBe(opened);
  }
});
