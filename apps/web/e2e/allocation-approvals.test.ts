// SPDX-License-Identifier: Apache-2.0

// UI tests of deciding allocation drafts: a change drafted from an allocation's details and
// published, then approved from its row's menu on Capacity's Allocations, or found on the Drafts page
// and followed to its details.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changedShare } from "./test-allocations.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";
import { openDetailsOf } from "./test-details.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The Engineering Director's change to the share of the first allocation shown, drafted and
// published, with its work, its person and their row.
async function publishedDraft(page: Page) {
  await page.goto("/capacity?mode=people");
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
  const form = await changedShare(page, details);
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
  return { work, person, row };
}

test("approves a published allocation draft from its row's menu", async ({
  page,
}) => {
  // Given the Engineering Director's change to an allocation's share, drafted and published
  const { work, row } = await publishedDraft(page);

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

test("lists a published allocation draft on the Drafts page, linked to its details", async ({
  page,
}) => {
  // Given the Engineering Director's change to an allocation's share, drafted and published
  const { work, person } = await publishedDraft(page);
  const named = `${person} on ${work}`;

  // When it's found on the Drafts page, and its details' Show on Capacity is followed
  await page.goto("/drafts");
  await openDetailsOf(page, named);
  await page.getByRole("link", { name: "Show on Capacity" }).click();

  // Then Capacity's Allocations opens with the allocation's details
  await expect(
    page.getByRole("heading", { name: `${person}: ${work}` }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/capacity\?.*open=/u);

  // And it's approved from the Drafts page, leaving nothing waiting
  await page.goto("/drafts");
  await page
    .getByRole("checkbox", { name: `Select the draft of ${named}` })
    .click();
  await page.getByRole("button", { name: "Approve 1 draft…" }).click();
  const approved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/drafts/approval"),
  );
  await page
    .getByRole("dialog", { name: "Approve 1 draft?" })
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  expect((await approved).ok()).toBe(true);
});
