// SPDX-License-Identifier: Apache-2.0

// Steps the UI tests of Capacity's Allocations share: changing an allocation's share from its details.

import { expect, type Locator, type Page } from "@playwright/test";

// Opens Change from an allocation's details and chooses another share from the keyboard, as the
// segmented choice's inputs are hidden, two steps from the share it opened on; gives the form.
export async function changedShare(
  page: Page,
  details: Locator,
): Promise<Locator> {
  await details.getByRole("button", { name: "Change", exact: true }).click();
  const form = page.getByRole("region", { name: "Change allocation" });
  await expect(form.getByLabel("From", { exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const chosen = String(
    await form.getByRole("radio", { checked: true }).getAttribute("value"),
  );
  // Twice, since a choice once put the cursor back in From, where the second key did nothing
  const percentages = ["10", "25", "50", "75", "90", "100"];
  const step = chosen === "10" ? 1 : -1;
  const key = step === 1 ? "ArrowRight" : "ArrowLeft";
  await page.keyboard.press(key);
  await page.keyboard.press(key);
  await expect(form.getByRole("radio", { checked: true })).toHaveAttribute(
    "value",
    String(percentages[percentages.indexOf(chosen) + 2 * step]),
  );
  return form;
}
