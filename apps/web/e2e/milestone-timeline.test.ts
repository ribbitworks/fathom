// SPDX-License-Identifier: Apache-2.0

// UI tests of Milestones' timeline: a milestone has no details of its own, so its row there offers
// none, as its row in the table doesn't, and its name opens its menu instead.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("offers no Show details on a milestone's timeline row, as its table row doesn't", async ({
  page,
}) => {
  // Given a milestone put on Milestones' timeline from its row's menu
  await page.goto("/projects?tab=milestones");
  const grid = page.getByRole("grid", { name: "Milestones" });
  const rowMenu = grid.getByRole("button", { name: /^Actions for / }).first();
  const name = String(await rowMenu.getAttribute("aria-label")).replace(
    "Actions for ",
    "",
  );
  await rowMenu.click();
  await expect(
    page.getByRole("menuitem", { name: "Show details" }),
  ).toHaveCount(0);
  // It may be on the timeline already, from an earlier run, when its menu doesn't offer adding it.
  const add = page.getByRole("menuitem", { name: "Add to timeline" });
  if ((await add.count()) > 0) await add.click();
  else await page.keyboard.press("Escape");

  // When the Timeline is shown and the milestone's row menu opened
  await page
    .getByRole("radiogroup", { name: "What the page shows" })
    .getByText("Timeline", { exact: true })
    .click();
  await page.getByRole("button", { name, exact: true }).click();

  // Then selecting its name opens its menu, offering to take it off, and no Show details
  await expect(
    page.getByRole("menuitem", { name: "Remove from timeline" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Show details" }),
  ).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Remove from timeline" }).click();
});
