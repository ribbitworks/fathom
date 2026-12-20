// SPDX-License-Identifier: Apache-2.0

// UI tests of a link to a heading on a Help page: the page opens with the heading in view under the
// top bar, not behind it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens a link to a heading with the heading under the top bar", async ({
  page,
}) => {
  // Given a link to a heading far down a Help page
  await page.goto("/help/features#group-the-table");

  // Then the heading is in view, below the top bar
  const heading = page.getByRole("heading", { name: "Group the Table" });
  await expect(heading).toBeInViewport();
  const bar = await page.getByRole("banner").boundingBox();
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? 0)
    .toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0));
});
