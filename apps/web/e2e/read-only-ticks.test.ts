// SPDX-License-Identifier: Apache-2.0

// UI tests of a tick box that can't be changed: the pointer stays the arrow over it, as over any
// value read only.

import type { Locator } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

// Every tick box and label in the part of the page given keeps the arrow when pointed at.
async function expectArrowOver(part: Locator) {
  const pointedAt = part.locator("input[type=checkbox], label");
  const count = await pointedAt.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    await expect(pointedAt.nth(index)).toHaveCSS("cursor", "default");
  }
}

test.describe("as the Administrator", () => {
  test.use({ storageState: signedInAs("fathomAdministrator") });

  test("keeps the arrow over a role's read-only grants", async ({ page }) => {
    // Given a role's details, whose Grants are read only
    await page.goto("/roles");
    const row = page.locator("[role=grid] tbody tr").filter({
      hasText: "Engineering Director",
    });
    await row.hover();
    await row
      .getByRole("button", { name: "Show details of Engineering Director" })
      .click();
    const grants = page.getByRole("region", { name: "Engineering Director" });
    const tick = grants.getByRole("checkbox").first();
    await expect(tick).toBeVisible();

    // When pointing at any tick box or its label
    // Then the pointer is the arrow, never a hand or a no-entry sign
    await expectArrowOver(grants);
  });
});

test.describe("as a role that sees Application settings but can't change them", () => {
  test.use({ storageState: signedInAs("engineeringDirector") });

  test("keeps the arrow over the password settings' tick boxes", async ({
    page,
  }) => {
    // Given Application settings, which this role may only read
    await page.goto("/settings");
    const kinds = page.getByRole("group").filter({
      has: page.getByRole("checkbox"),
    });
    await expect(kinds.first()).toBeVisible();

    // When pointing at any tick box or its label
    // Then the pointer is the arrow
    await expectArrowOver(page.locator("main"));
  });
});
