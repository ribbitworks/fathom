// SPDX-License-Identifier: Apache-2.0

// UI tests of making a planned hire a feature team's lead in its details on the Org chart, and, as
// the Engineering Director, of the server's refusal of a change, named in the row's picker opened
// again, with nothing saved. Each test leaves no change behind.

import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  privateLink,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("featureLead") });

// Whatever a test drafted is discarded, however it ended, and nothing else, so the account's
// seeded changes stay for the tests after it.
let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

const openTeam = async (page: Page, name: string) => {
  await page.goto("/org-chart?teams=feature");
  await page
    .getByRole("button", { name: "Feature teams", exact: true })
    .click();
  await page.getByRole("menuitem", { name }).click();
  return page.getByRole("region", { name });
};

// A row of the team's details, by its label.
const row = (
  panel: Locator,
  label: "Name" | "Feature lead" | "Members" | "Planned hires",
) =>
  panel
    .getByRole("term")
    .getByText(label, { exact: true })
    .locator("xpath=ancestor::*[dt][1]");

const choose = async (page: Page, label: string, option: RegExp) => {
  await page.getByRole("button", { name: `Change ${label}` }).click();
  await page.getByRole("option", { name: option }).click();
};

test("makes a planned hire a team's lead without putting it on the team", async ({
  page,
}) => {
  // Given the Feature Lead in Data pipeline's details, whose members can't be changed there
  const panel = await openTeam(page, "Data pipeline");
  await expect(
    page.getByRole("button", { name: "Change Members" }),
  ).toHaveCount(0);

  // When an unnamed planned hire is chosen as its lead
  await choose(page, "Feature lead", /^Engineering Manager, TBD-/u);

  // Then it leads the team, though allocations alone put it on the team
  await expect(row(panel, "Feature lead")).toContainText(
    /Engineering Manager, TBD-\d+/u,
  );
  await expect(panel).not.toContainText("Planned hires");
  await expect(privateLink(page)).toHaveText("Private (1)");
});

test.describe("as the Engineering Director", () => {
  test.use({ storageState: signedInAs("engineeringDirector") });

  test("opens Name again on a refused change, with the reason under it, saving nothing", async ({
    page,
  }) => {
    // Given Identity's details
    const panel = await openTeam(page, "Identity");

    // When it is given another team's name
    await page.getByRole("button", { name: "Change Name" }).click();
    const picker = panel.getByRole("textbox", { name: "Name" });
    await picker.fill("Data pipeline");
    await page.keyboard.press("Enter");

    // Then Name is open again, refused, with the cursor in it, the name still entered and the
    // reason under the row, and nothing waits to be published
    const name = row(panel, "Name");
    await expect(picker).toBeFocused();
    await expect(picker).toHaveAttribute("aria-invalid", "true");
    await expect(picker).toHaveValue("Data pipeline");
    await expect(name.locator("[id$='-problem']")).toHaveText(
      "Another feature team has that name",
    );
    expect(await unpublishedKeys(page)).toEqual(noted);

    // And Esc puts the row back
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(name).toContainText("Identity");
  });
});
