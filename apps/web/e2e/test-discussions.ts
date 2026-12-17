// SPDX-License-Identifier: Apache-2.0

// Opening a feature's discussion beside its details, for the UI tests of discussions.

import type { Locator, Page } from "@playwright/test";
import { openDetailsOf } from "./test-details.ts";

// The discussion of a feature on Features, opened beside its details.
export async function openFeatureDiscussion(
  page: Page,
  feature: string,
): Promise<Locator> {
  await page.goto("/features");
  await openDetailsOf(page, feature);
  await page.getByRole("button", { name: "Open Discussion" }).press("Enter");
  return page.getByRole("region", { name: "Discussion" });
}
