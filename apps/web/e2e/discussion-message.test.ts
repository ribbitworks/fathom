// SPDX-License-Identifier: Apache-2.0

// UI tests of writing a message in a record's discussion: an empty one refused, Esc keeping words
// typed, Ctrl+Enter posting, a message kept through Back until discarded, and its buttons in its panel
// and in view in a short window, in the editor and the Markdown alike, with messages or none.

import type { Locator } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

test.use({ storageState: signedInAs("productManager") });

test("refuses an empty message until words are typed, keeps them on Esc, and posts on Ctrl+Enter", async ({
  page,
}) => {
  // Given a feature's discussion, beside its details
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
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
  await expect(discussion.getByRole("button", { name: "Post" })).toBeInViewport(
    { ratio: 1 },
  );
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

test("keeps a message being written through Back, and closes the discussion once it is discarded", async ({
  page,
}) => {
  // Given a message being written in a feature's discussion
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  await discussion.getByRole("button", { name: "Add message" }).click();
  await page.keyboard.type("Fictional words kept through Back");

  // When Back takes the discussion out of the address
  await page.goBack();

  // Then the message stays
  await expect(discussion.getByRole("textbox", { name: "Message" })).toHaveText(
    "Fictional words kept through Back",
  );

  // And discarding it closes the discussion
  await discussion.getByRole("button", { name: "Cancel" }).click();
  await page
    .getByRole("dialog", { name: "Discard the message?" })
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(discussion).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open Discussion" }),
  ).toBeVisible();
});

// Post and Cancel whole, in the panel as well as the window, which a page scrolled to them would be.
async function expectButtonsWhole(discussion: Locator) {
  const panel = await discussion.boundingBox();
  for (const name of ["Post", "Cancel"]) {
    const button = discussion.getByRole("button", { name });
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = await button.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
      (panel?.y ?? 0) + (panel?.height ?? 0),
    );
  }
}

for (const [feature, messages, hasMessages] of [
  ["Mobile Approvals", "with messages", true],
  ["Audit Export", "with none", false],
] as const) {
  for (const newestFirst of [false, true]) {
    for (const height of [800, 600]) {
      test(`shows Post and Cancel whole as a message is started, and in its Markdown, in a window ${String(height)} pixels tall, ${newestFirst ? "newest" : "oldest"} first, in a discussion ${messages}`, async ({
        page,
      }) => {
        // Given an account's order for its messages, answered here so the account keeps its own
        await page.route("**/api/account-settings", async (route) => {
          const response = await route.fetch();
          const settings = (await response.json()) as object;
          await route.fulfill({ response, json: { ...settings, newestFirst } });
        });
        await page.setViewportSize({ width: 1280, height });
        const discussion = await openFeatureDiscussion(page, feature);
        await expect(
          hasMessages
            ? discussion.getByRole("list", { name: "Messages" })
            : discussion.getByText("No messages yet."),
        ).toBeVisible();

        await discussion.getByRole("button", { name: "Add message" }).click();

        await expect(
          discussion.getByRole("textbox", { name: "Message" }),
        ).toBeFocused();
        await expectButtonsWhole(discussion);

        // And once the Markdown shows in place of the editor
        await discussion.getByText("Markdown", { exact: true }).click();
        await expect(
          discussion.getByRole("textbox", { name: "Markdown" }),
        ).toBeVisible();
        await expectButtonsWhole(discussion);
      });
    }
  }
}
