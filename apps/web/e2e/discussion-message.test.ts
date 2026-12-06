// SPDX-License-Identifier: Apache-2.0

// UI test of writing a message in a record's discussion: an empty one refused, Esc keeping words
// typed, and Ctrl+Enter posting.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("refuses an empty message until words are typed, keeps them on Esc, and posts on Ctrl+Enter", async ({
  page,
}) => {
  // Given a feature's discussion, beside its details
  await page.goto("/features");
  await page
    .getByRole("row", { name: /Mobile Approvals/ })
    .first()
    .hover();
  await page
    .getByRole("button", { name: "Show details of Mobile Approvals" })
    .click();
  await page.getByRole("button", { name: "Open Discussion" }).click();
  const discussion = page.getByRole("region", { name: "Discussion" });
  await expect(
    discussion.getByRole("list", { name: "Messages" }),
  ).toBeVisible();

  // When an empty message is posted
  await discussion.getByRole("button", { name: "Add message" }).click();
  const editor = discussion.getByRole("textbox", { name: "Message" });
  await expect(editor).toBeFocused();
  await discussion.getByRole("button", { name: "Post" }).click();

  // Then it's refused, the editor outlined, until words are typed
  const refusal = discussion.getByRole("alert");
  await expect(refusal).toHaveText("Message needed");
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  await expect(editor).toBeFocused();
  await page.keyboard.type("Fictional words for the UI test");
  await expect(refusal).toHaveCount(0);
  await expect(editor).not.toHaveAttribute("aria-invalid", "true");

  // And Esc with words typed keeps them, asking nothing
  await page.keyboard.press("Escape");
  await page.keyboard.type("!");
  await expect(editor).toHaveText("Fictional words for the UI test!");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // And Ctrl+Enter posts it, last in the list, with focus on Add message
  await page.keyboard.press("Control+Enter");
  await expect(discussion.getByRole("listitem").last()).toContainText(
    "Fictional words for the UI test!",
  );
  await expect(
    discussion.getByRole("button", { name: "Add message" }),
  ).toBeFocused();
});
