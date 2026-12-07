// SPDX-License-Identifier: Apache-2.0

// UI test of mentioning someone in a record's discussion: the @ list drawn over the side panels,
// narrowed as a name is typed, and the mention posted, shown by the account's name.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("lists the readers over the panels on @, and posts the one picked as a mention", async ({
  page,
}) => {
  // Given a feature's discussion, beside its details, with a message being written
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
