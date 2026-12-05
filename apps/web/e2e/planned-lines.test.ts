// SPDX-License-Identifier: Apache-2.0

// UI tests of a change of manager planned for a later day on People: one approved is taken back by
// choosing the manager before it again on its day, which leaves the data as it was.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { send, settleChangesSince, unpublishedKeys } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

// The first day of the month after next, always later than today.
const later = (() => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1))
    .toISOString()
    .slice(0, 10);
})();

const person = "Samuel Richter";
const before = "Atmananda Ganaka";
const planned = "Max Munk";

// Chooses a manager in the person's Reports to on the day shown, answering the change it sent.
async function chooseManager(page: Page, name: string) {
  const cell = page.locator('[id^="cell-"][id$="-managerId"]').first();
  await cell.click();
  await page.keyboard.press("Enter");
  const sent = page.waitForRequest(
    (request) =>
      request.method() === "PATCH" &&
      new URL(request.url()).pathname.startsWith("/api/people/"),
  );
  await page.getByRole("option", { name }).first().click();
  const request = await sent;
  expect((await request.response())?.ok()).toBe(true);
  return {
    id: new URL(request.url()).pathname.split("/").at(-1) as string,
    body: request.postDataJSON() as { managerFrom?: string },
  };
}

test("takes back an approved plan by choosing the manager before it on its day", async ({
  page,
}) => {
  // Given a change of manager planned for a later day, published and approved
  const noted = await unpublishedKeys(page);
  await page.goto(`/people?day=${later}`);
  await page.getByRole("textbox", { name: "Search people" }).fill(person);
  const { id } = await chooseManager(page, planned);
  expect(await settleChangesSince(page, noted, "publish")).toBe(true);
  const approved = await send(page, "POST", "/api/drafts/approval", {
    people: [id],
  });
  expect(approved.ok).toBe(true);
  await page.reload();
  await page.getByRole("textbox", { name: "Search people" }).fill(person);

  // When the manager before it is chosen again on that day
  const { body } = await chooseManager(page, before);

  // Then the change is dated from the planned day and drafted, and once approved the manager
  // before the plan stays on its day
  expect(body.managerFrom).toBe(later);
  await expect(
    page.locator('[id^="cell-"][id$="-managerId"]').first(),
  ).toContainText(`Draft: changed from “${planned}”`);
  expect(await settleChangesSince(page, noted, "publish")).toBe(true);
  const takenBack = await send(page, "POST", "/api/drafts/approval", {
    people: [id],
  });
  expect(takenBack.ok).toBe(true);
  await page.reload();
  await page.getByRole("textbox", { name: "Search people" }).fill(person);
  await expect(
    page.locator('[id^="cell-"][id$="-managerId"]').first(),
  ).toHaveText(before);
});
