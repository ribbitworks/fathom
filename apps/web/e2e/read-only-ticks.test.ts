// SPDX-License-Identifier: Apache-2.0

// UI tests of a tick box that can't be changed: the pointer stays the arrow over it, as over any
// value read only.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("fathomAdministrator") });

test("keeps the arrow over a role's read-only grants", async ({ page }) => {
  // Given a role's details, whose Grants are read only
  await page.goto("/roles");
  const row = page.locator("[role=grid] tbody tr").filter({
    hasText: "Engineering Director",
  });
  await row.hover();
  await row.getByRole("button", { name: /^Show details of / }).click();
  const grants = page.getByRole("region", { name: "Engineering Director" });
  const tick = grants.getByRole("checkbox").first();
  await expect(tick).toBeVisible();

  // When pointing at any tick box or its label
  const pointedAt = grants.locator("input[type=checkbox], label");
  const count = await pointedAt.count();
  expect(count).toBeGreaterThan(0);

  // Then the pointer is the arrow, never a hand or a no-entry sign
  for (let index = 0; index < count; index += 1) {
    await expect(pointedAt.nth(index)).toHaveCSS("cursor", "default");
  }
});
