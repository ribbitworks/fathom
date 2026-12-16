// SPDX-License-Identifier: Apache-2.0

// UI test of mentioning someone in a record's discussion: the @ list drawn over the side panels,
// narrowed as a name is typed, and the mention posted, shown by the account's name; and the list
// kept under the @ in a short window, scrolling to the account the arrow keys move to.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

test.use({ storageState: signedInAs("productManager") });

test("lists the readers over the panels on @, and posts the one picked as a mention", async ({
  page,
}) => {
  // Given a feature's discussion, beside its details, with a message being written
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  await discussion.getByRole("button", { name: "Add message" }).click();

  // When @ is typed
  await page.keyboard.type("@");

  // Then the readers are listed, each one in the list's view drawn over the panels
  const list = page.getByRole("listbox", { name: "Accounts" });
  await expect(list.getByRole("option").first()).toBeVisible();
  const hidden = await page.evaluate<
    string[]
  >(`[...document.querySelectorAll("[role=option]")].flatMap((option) => {
    const box = option.getBoundingClientRect();
    const shown = option.closest("[role=listbox]").parentElement.getBoundingClientRect();
    const y = box.y + box.height / 2;
    if (y < shown.top || y > shown.bottom) return [];
    const top = document.elementFromPoint(box.x + box.width / 2, y);
    return option.contains(top) ? [] : [option.textContent];
  })`);
  expect(hidden).toEqual([]);

  // And typing narrows them, Enter mentions the one highlighted, and posting shows it by name
  await page.keyboard.type("fea");
  await expect(list.getByRole("option")).toHaveText([/^Feature Lead/]);
  await page.keyboard.press("Enter");
  await page.keyboard.type("can you look?");
  await discussion.getByRole("button", { name: "Post" }).click();
  await expect(discussion.getByRole("listitem").last()).toContainText(
    "@Feature Lead can you look?",
  );
});

test("keeps the list under the @ with little room there, scrolling to the account moved to", async ({
  page,
}) => {
  // Given a message being written at the foot of a short window
  await page.setViewportSize({ width: 1440, height: 800 });
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  await discussion.getByRole("button", { name: "Add message" }).click();

  // When @ is typed, and the up arrow moves to the last account
  await page.keyboard.type("@");
  const options = page
    .getByRole("listbox", { name: "Accounts" })
    .getByRole("option");
  await expect(options.first()).toBeInViewport({ ratio: 1 });
  await expect(options.last()).not.toBeInViewport();
  await page.keyboard.press("ArrowUp");

  // Then the last is scrolled to whole, and the editor's tabs above aren't covered
  await expect(options.last()).toBeInViewport({ ratio: 1 });
  await discussion
    .getByText("Markdown", { exact: true })
    .click({ trial: true });

  // And with the pointer resting on one account, only the one the keys move to is shaded
  await options.last().hover();
  await page.keyboard.press("ArrowUp");
  await expect(options.last()).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(options.nth(-2)).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
});
