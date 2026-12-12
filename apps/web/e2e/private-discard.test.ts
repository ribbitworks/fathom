// SPDX-License-Identifier: Apache-2.0

// UI test of discarding someone else's waiting draft privately: the row shows the account's own
// change, ringed, saying what it does, above the waiting draft and Live, which marks the live values
// the waiting draft changes, all before the server answers, with no Live row for a new record;
// discarding that change shows the waiting draft again.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  answeredAt,
  holdSending,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("shows a private discard of a waiting draft on its row, ringed, above the draft and Live", async ({
  page,
}) => {
  // Given Mobile Approvals, with someone else's draft waiting
  const noted = await unpublishedKeys(page);
  await page.goto("/features");
  const grid = page.getByRole("grid", { name: "Features" });
  const rows = grid.locator("tbody tr").filter({ hasText: "Mobile Approvals" });
  const cell = await rows
    .first()
    .locator("[data-record-cell]")
    .first()
    .getAttribute("data-record-cell");
  const path = `/api/records/feature/${String(cell?.split(" ")[0])}/draft`;
  const discard = async (item: string) => {
    await grid
      .getByRole("button", { name: "Actions for Mobile Approvals" })
      .first()
      .click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  // When the draft is discarded from the row's menu, with the server's answer held back
  const answer = await holdSending(page, path, "DELETE");
  await discard("Discard draft");

  // Then the account's own change comes first, ringed, saying it discards the draft, then the
  // waiting draft, then Live, marking the live value the waiting draft changes
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Discards the draft, private");
  await expect(rows.first().locator("[class*=privateMark]")).toHaveCount(1);
  await expect(rows.nth(1)).toHaveClass(/sharedRow/u);
  // The waiting draft's row isn't heard, so its cells are found by their text.
  const description = rows
    .nth(1)
    .locator("td", { hasText: "Approve requests from a phone." });
  await expect(description).toContainText("Draft: filled in");
  await expect(rows.nth(1)).not.toContainText("Discards the draft");
  await expect(rows.nth(2)).toHaveClass(/recordLiveRow/u);
  await expect(
    rows.nth(2).locator("td", { hasText: "Mar 2027" }),
  ).toContainText("live");

  // And once the server answers, the rows stay
  const answered = answeredAt(page, path, "DELETE");
  answer();
  expect((await answered).ok()).toBe(true);
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Discards the draft, private");

  // And under Live only, the value the waiting draft changes is marked as live, in its row and its
  // details, as under any private change over that draft
  await page.goto("/features?show=live");
  const live = grid.getByRole("row", { name: /Mobile Approvals/u });
  await expect(live).toHaveCount(1);
  await expect(live.getByRole("gridcell", { name: /Mar 2027/u })).toContainText(
    "Live. A private change isn't submitted yet.",
  );
  await live.getByText("Mobile Approvals").hover();
  await page
    .getByRole("button", { name: "Show details of Mobile Approvals" })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Mobile Approvals" })
      .getByRole("definition")
      .filter({ hasText: "Mar 2027" }),
  ).toContainText("Live. A private change isn't submitted yet.");

  // And when the private discard is itself discarded, with the answer held back, the waiting draft
  // shows again over Live at once
  await page.goto("/features");
  await expect(rows).toHaveCount(3);
  const answerAgain = await holdSending(page, path, "DELETE");
  await discard("Discard private change");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Approve requests from a phone.");
  await expect(rows.nth(1)).toHaveClass(/recordLiveRow/u);
  const answeredAgain = answeredAt(page, path, "DELETE");
  answerAgain();
  expect((await answeredAgain).ok()).toBe(true);
  await expect(rows).toHaveCount(2);
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

test("shows a private discard of a waiting new record on its row, ringed, above the draft, with no Live row", async ({
  page,
}) => {
  // Given Shift Handover Notes, drafted to be added and waiting
  const noted = await unpublishedKeys(page);
  await page.goto("/features");
  const grid = page.getByRole("grid", { name: "Features" });
  const rows = grid
    .locator("tbody tr")
    .filter({ hasText: "Shift Handover Notes" });
  const cell = await rows
    .first()
    .locator("[data-record-cell]")
    .first()
    .getAttribute("data-record-cell");
  const path = `/api/records/feature/${String(cell?.split(" ")[0])}/draft`;
  const discard = async (item: string) => {
    await grid
      .getByRole("button", { name: "Actions for Shift Handover Notes" })
      .first()
      .click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  // When the draft is discarded from the row's menu, with the server's answer held back
  const answer = await holdSending(page, path, "DELETE");
  await discard("Discard draft");

  // Then the account's own change comes first, ringed, saying it discards the draft, then the
  // waiting draft, and no Live row, since the record isn't live
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Discards the draft, private");
  await expect(rows.first().locator("[class*=privateMark]")).toHaveCount(1);
  await expect(rows.nth(1)).toHaveClass(/sharedRow/u);
  await expect(rows.nth(1)).not.toContainText("Discards the draft");

  // And once the server answers, the rows stay
  const answered = answeredAt(page, path, "DELETE");
  answer();
  expect((await answered).ok()).toBe(true);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Discards the draft, private");
  await expect(rows.nth(1)).toHaveClass(/sharedRow/u);

  // And Live only leaves it out
  await page.goto("/features?show=live");
  await expect(grid.locator("tbody tr").first()).toBeVisible();
  await expect(rows).toHaveCount(0);

  // And when the private discard is itself discarded, the waiting draft shows again alone
  await page.goto("/features");
  await expect(rows).toHaveCount(2);
  const answeredAgain = answeredAt(page, path, "DELETE");
  await discard("Discard private change");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).not.toContainText("Discards the draft");
  expect((await answeredAgain).ok()).toBe(true);
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});
