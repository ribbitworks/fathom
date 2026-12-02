// SPDX-License-Identifier: Apache-2.0

// UI tests of deciding allocation drafts on Capacity's Allocations: a change drafted from an
// allocation's details and published, then approved from its row's menu.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("approves a published allocation draft from its row's menu", async ({
  page,
}) => {
  // Given the Engineering Director's change to an allocation's share, drafted and published
  await page.goto("/capacity?mode=allocations");
  const grid = page.getByRole("grid", { name: "Allocations by month" });
  await expect(grid).toBeVisible();
  const noted = await unpublishedKeys(page);
  const line = grid.getByRole("button", { name: /^Show details of / }).first();
  const work = String(await line.getAttribute("aria-label")).replace(
    "Show details of ",
    "",
  );
  await line.click();
  const details = page
    .getByRole("region")
    .filter({ has: page.getByRole("heading", { name: "Months" }) })
    // The panel, before its own Months section.
    .first();
  // The details' title names the person and the work, such as "Casey Fictional: Checkout"
  const title = String(
    await details.getByRole("heading").first().textContent(),
  );
  const person = title.slice(0, title.lastIndexOf(": "));
  const row = grid.getByRole("row").filter({ hasText: person }).first();
  await details.getByRole("button", { name: "Change", exact: true }).click();
  const form = page.getByRole("region", { name: "Change allocation" });
  // Another share, from the keyboard, as the segmented choice's inputs are hidden
  await expect(form.getByLabel("From", { exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const chosen = String(
    await form.getByRole("radio", { checked: true }).getAttribute("value"),
  );
  // Twice, since a choice once put the cursor back in From, where the second key did nothing
  const key = chosen === "10" ? "ArrowRight" : "ArrowLeft";
  await page.keyboard.press(key);
  await page.keyboard.press(key);
  await expect(form.getByRole("radio", { checked: true })).not.toHaveAttribute(
    "value",
    chosen,
  );
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/allocations/changes"),
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  expect(await settleChangesSince(page, noted, "publish")).toBe(true);
  await page.reload();
  await expect(grid).toBeVisible();

  // When its row's menu approves it
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page
    .getByRole("menuitem", { name: `Approve ${work}'s draft…` })
    .click();
  const dialog = page.getByRole("dialog", { name: "Approve 1 draft?" });
  await expect(dialog.getByText(` on ${work}`)).toBeVisible();
  const approved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/drafts/approval"),
  );
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();

  // Then it's approved, and its row offers no draft to approve
  expect((await approved).ok()).toBe(true);
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await expect(
    page.getByRole("menuitem", { name: `Approve ${work}'s draft…` }),
  ).toHaveCount(0);
});
