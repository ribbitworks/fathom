// SPDX-License-Identifier: Apache-2.0

// Waiting, in a UI test, for a record added from a table's empty row to show as saved.

import type { Locator } from "@playwright/test";

import { expect } from "./test-fixtures.ts";

// The first save after the development server starts waits for its code to be built.
const firstSaveTimeout = 15_000;

// While a record added from the empty row is saved, it is drawn as a tinted draft row, which can
// show beside the saved row for a moment.
export async function expectAddedRow(table: Locator, name: RegExp) {
  const rows = table.getByRole("row", { name });
  await expect(rows).toHaveCount(1, { timeout: firstSaveTimeout });
  await expect(rows).not.toHaveClass(/draftRow/u);
  await expect(rows.locator("[class*=privateMark]")).not.toHaveCount(0);
}
