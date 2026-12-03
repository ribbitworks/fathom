// SPDX-License-Identifier: Apache-2.0

// UI test of leaving a note being written: Cancel and the close button ask before dropping it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("asks before Cancel or the close button drops a note being written, and saves nothing on Discard", async ({
  page,
}) => {
  // Given a note being written in a feature's empty Notes cell
  await page.goto("/features");
  await page
    .getByRole("textbox", { name: "Search features" })
    .fill("Report Builder");
  const changes = changesSent(page);
  const cell = page.locator('[id^="cell-"][id$="-note"]').first();
  await cell.click();
  const panel = page.getByRole("region", { name: "Notes" });
  const editor = panel.getByRole("textbox", { name: "Note" });
  await editor.fill("Fictional words");

  // When it's cancelled, and kept
  await panel.getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("dialog", {
    name: "Discard changes to the note?",
  });
  await question.getByRole("button", { name: "Keep writing" }).click();

  // Then what was written is still there, with focus back on Cancel
  await expect(question).toHaveCount(0);
  await expect(editor).toHaveText("Fictional words");
  await expect(panel.getByRole("button", { name: "Cancel" })).toBeFocused();

  // And once it's closed and discarded, the note closes with nothing saved, and focus on its cell
  await panel.getByRole("button", { name: "Close note" }).click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(panel).toHaveCount(0);
  await expect(cell).toBeFocused();
  expect(changes).toEqual([]);
});
