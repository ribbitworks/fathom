// SPDX-License-Identifier: Apache-2.0

// UI tests of the pencils in a details panel: one shows at a time, by the pointer or by focus.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("featureLead"), reducedMotion: "reduce" });

// A feature's details, beside Features, with the pencils of Priority and Status.
async function auditExport(page: Page) {
  await page.goto("/features");
  await page
    .getByRole("row", { name: /Audit Export/ })
    .first()
    .hover();
  await page
    .getByRole("button", { name: "Show details of Audit Export" })
    .click();
  const panel = page.getByRole("region", { name: "Audit Export" });
  return {
    panel,
    priority: panel.getByRole("button", { name: "Change Priority" }),
    status: panel.getByRole("button", { name: "Change Status" }),
  };
}

test("shows one pencil, the pointed row's, and the focused row's once the pointer leaves", async ({
  page,
}) => {
  // Given a feature's details, with focus back on Priority's pencil after closing its editor
  const { panel, priority: focused, status: pointed } = await auditExport(page);
  await panel.getByText("Priority", { exact: true }).hover();
  await focused.click();
  await page.keyboard.press("Escape");
  await expect(focused).toBeFocused();

  // When the pointer is on Status
  await panel.getByText("Status", { exact: true }).hover();

  // Then only Status's pencil shows
  await expect(pointed).toHaveCSS("opacity", "1");
  await expect(focused).toHaveCSS("opacity", "0");

  // And once the pointer leaves the panel, the focused row's pencil shows again
  await page.getByRole("heading", { level: 1 }).hover();
  await expect(focused).toHaveCSS("opacity", "1");
  await expect(pointed).toHaveCSS("opacity", "0");
});

test("shows the focused pencil alone once a key is pressed, with the pointer still on another row", async ({
  page,
}) => {
  // Given the pointer resting on Status
  const { panel, priority, status } = await auditExport(page);
  await panel.getByText("Status", { exact: true }).hover();
  await expect(status).toHaveCSS("opacity", "1");

  // When focus moves by keyboard to Priority's pencil
  await priority.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(priority).toBeFocused();

  // Then only Priority's pencil shows
  await expect(priority).toHaveCSS("opacity", "1");
  await expect(status).toHaveCSS("opacity", "0");
});
