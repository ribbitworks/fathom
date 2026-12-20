// SPDX-License-Identifier: Apache-2.0

// Steps the UI tests of an added column on People share: adding it through New column, and finding a
// person's cell in it.

import type { Locator, Page } from "@playwright/test";

import { expect } from "./test-fixtures.ts";

// The column New column's dialog adds, as the server answers, once the dialog has closed.
export async function addedColumn(
  page: Page,
  dialog: Locator,
): Promise<{
  id: string;
  type: string;
  unit: string | null;
  linkedTable: string | null;
}> {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as {
    field: {
      id: string;
      type: string;
      unit: string | null;
      linkedTable: string | null;
    };
  };
  await expect(dialog).toHaveCount(0);
  return field;
}

// Samuel Richter's cell in a column, found by search and focused.
export async function focusedCell(
  page: Page,
  fieldId: string,
): Promise<Locator> {
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const cell = page
    .getByRole("row", { name: /^Samuel Richter / })
    .locator(`[id^="cell-"][id$="-${fieldId}"]`);
  await cell.focus();
  return cell;
}
