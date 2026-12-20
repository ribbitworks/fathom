// SPDX-License-Identifier: Apache-2.0

// UI tests of controls brought into view in a scrolling panel: they keep room for their whole focus
// ring at the panel's edge.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  viewport: { width: 1280, height: 600 },
});

test("leaves room for Post's whole focus ring as a message is started in a short window", async ({
  page,
}) => {
  // Given a feature's discussion in a window too short to show all of it
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");

  // When a message is started, and focus goes to Post from the keyboard
  await discussion.getByRole("button", { name: "Add message" }).click();
  await expect(
    discussion.getByRole("textbox", { name: "Message" }),
  ).toBeFocused();
  const post = discussion.getByRole("button", { name: "Post" });
  await page.keyboard.press("Shift");
  await post.focus();

  // Then the panel shows the whole ring under it
  const room = await page.evaluate<{ ring: number; below: number }>(`(() => {
    const post = document.activeElement;
    const style = getComputedStyle(post);
    let frame = post.parentElement;
    while (getComputedStyle(frame).overflowY === "visible") frame = frame.parentElement;
    return {
      ring: parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth),
      below: frame.getBoundingClientRect().bottom - post.getBoundingClientRect().bottom,
    };
  })()`);
  expect(room.ring).toBeGreaterThan(0);
  expect(room.below).toBeGreaterThanOrEqual(room.ring);
});
