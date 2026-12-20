// SPDX-License-Identifier: Apache-2.0

// UI tests, in Safari's engine too, that a moment reads in Fathom's own words, its day and time
// joined by a comma, as every browser joins them alike.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("words the change history's times as a day, a comma and a time", async ({
  page,
}) => {
  // Given the change history
  await page.goto("/history");

  // Then its first entry's time reads such as Dec 19, 2026, 3:55 AM, never with at
  const time = page.locator("li time").first();
  await expect(time).toHaveText(
    /^\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?[AP]M$/u,
  );
});
