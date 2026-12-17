// SPDX-License-Identifier: Apache-2.0

// UI tests of the reader's own message: edited in place, an empty edit refused, Esc keeping the
// words, Ctrl+Enter saving, and deleted with Undo.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

test.use({ storageState: signedInAs("productManager") });

test("edits a message in place, refusing it empty, keeping words on Esc, and saving on Ctrl+Enter", async ({
  page,
}) => {
  // Given a message just posted in a feature's discussion
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  const words = `Fictional words to edit ${String(Date.now())}`;
  await discussion.getByRole("button", { name: "Add message" }).click();
  await page.keyboard.type(words);
  await page.keyboard.press("Control+Enter");
  const found = discussion.getByRole("listitem").filter({ hasText: words });
  await expect(found).toBeVisible();
  // Its words change below, so it's found again by its own element.
  const posted = discussion.locator(
    `[id="${String(await found.getAttribute("id"))}"]`,
  );

  // When it's opened in its editor
  const menu = posted.getByRole("button", {
    name: /^Actions for message at /,
  });
  await menu.click();
  await page.getByRole("menuitem", { name: "Edit message" }).click();

  // Then the editor holds its words, focused
  const editor = posted.getByRole("textbox", { name: "Message" });
  await expect(editor).toHaveText(words);
  await expect(editor).toBeFocused();

  // And its buttons are in view, though the message is too tall to show whole
  await expect(posted).not.toBeInViewport({ ratio: 1 });
  await expect(posted.getByRole("button", { name: "Save" })).toBeInViewport({
    ratio: 1,
  });

  // And typing goes after its words, once the editor has put its cursor on the page
  await expect
    .poll(async () =>
      page.evaluate(`(() => {
        const selection = getSelection();
        const focused = document.activeElement;
        if (selection?.focusNode == null || focused === null) return false;
        const after = document.createRange();
        after.setStart(selection.focusNode, selection.focusOffset);
        after.setEnd(focused, focused.childNodes.length);
        return focused.contains(selection.focusNode) && after.toString() === "";
      })()`),
    )
    .toBe(true);
  await page.keyboard.type("!");
  await expect(editor).toHaveText(`${words}!`);

  // When its words are cleared and it's saved, in a window made short
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await posted.getByRole("button", { name: "Save" }).click();

  // Then it's refused, the editor focused, with Save still in view
  await expect(posted.getByRole("alert")).toHaveText("Message needed");
  await expect(editor).toBeFocused();
  await expect(posted.getByRole("button", { name: "Save" })).toBeInViewport({
    ratio: 1,
  });

  // And Esc with words typed keeps them, asking nothing
  await page.keyboard.type(`${words}, edited by hand`);
  await expect(posted.getByRole("alert")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(editor).toHaveText(`${words}, edited by hand`);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // And Ctrl+Enter saves it, marked edited, with focus back on its ⋯
  await page.keyboard.press("Control+Enter");
  await expect(editor).toHaveCount(0);
  await expect(posted).toContainText(", edited");
  await expect(posted).toContainText(`${words}, edited by hand`);
  await expect(menu).toBeFocused();
});

test("deletes a message once asked, and brings it back with Undo", async ({
  page,
}) => {
  // Given a message just posted in a feature's discussion
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  const words = `Fictional words to delete ${String(Date.now())}`;
  await discussion.getByRole("button", { name: "Add message" }).click();
  await page.keyboard.type(words);
  await page.keyboard.press("Control+Enter");
  const posted = discussion.getByRole("listitem").last();
  await expect(posted).toContainText(words);

  // When it's deleted
  await posted
    .getByRole("button", { name: /^Actions for message at / })
    .click();
  await page.getByRole("menuitem", { name: "Delete message…" }).click();
  await page
    .getByRole("dialog", { name: "Delete the message?" })
    .getByRole("button", { name: "Delete" })
    .click();

  // Then Message deleted stands in its place
  await expect(posted).toContainText("Message deleted");
  await expect(posted).not.toContainText(words);

  // And Undo brings it back
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(posted).toContainText(words);
});
