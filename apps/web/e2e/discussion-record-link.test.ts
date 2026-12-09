// SPDX-License-Identifier: Apache-2.0

// UI test of linking a record in a record's discussion: the # list narrowed as a name is typed, and
// the key picked posted, shown as the key and the record's name, linked.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openFeatureDiscussion } from "./test-discussions.ts";

test.use({ storageState: signedInAs("productManager") });

test("lists the records found on #, and posts the one picked as its key and name", async ({
  page,
}) => {
  // Given a feature's discussion, beside its details, with a message being written
  const discussion = await openFeatureDiscussion(page, "Mobile Approvals");
  await discussion.getByRole("button", { name: "Add message" }).click();

  // When # and the start of a record's name are typed
  await page.keyboard.type("Same as #cedar");

  // Then the record is listed by its key and name, with its kind, and highlighted
  const list = page.getByRole("listbox", { name: "Records" });
  await expect(list.getByRole("option")).toHaveText([
    /^#CUSTOMER-\d+ Cedar Valley ClinicsCustomer$/u,
  ]);
  await expect(list.getByRole("option", { selected: true })).toHaveCount(1);

  // And Enter puts its key in, and posting shows the key and the record's name, linked
  await page.keyboard.press("Enter");
  await page.keyboard.type("first");
  await discussion.getByRole("button", { name: "Post" }).click();
  const posted = discussion.getByRole("listitem").last();
  await expect(posted).toContainText(
    /Same as #CUSTOMER-\d+\sCedar Valley Clinics first/u,
  );
  await expect(
    posted.getByRole("link", { name: "Cedar Valley Clinics" }),
  ).toBeVisible();
});
