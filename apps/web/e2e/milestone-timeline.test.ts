// SPDX-License-Identifier: Apache-2.0

// UI tests of Milestones' timeline: a milestone's row there opens its details, as its row in the
// table does.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens a milestone's details from its timeline row, as from its table row", async ({
  page,
}) => {
  // Given a milestone put on Milestones' timeline from its row's menu, which offers Show details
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
  ).toBeVisible();
  // It may be on the timeline already, from an earlier run, when its menu doesn't offer adding it.
  const add = page.getByRole("menuitem", { name: "Add to timeline" });
  if ((await add.count()) > 0) await add.click();
  else await page.keyboard.press("Escape");

  // When the Timeline is shown and the milestone's name selected
  await page
    .getByRole("radiogroup", { name: "What the page shows" })
    .getByText("Timeline", { exact: true })
    .click();
  await page.getByRole("button", { name, exact: true }).click();

  // Then its details open
  await expect(page.getByRole("region", { name })).toBeVisible();

  // And its row's menu there, from a right-click on its name, offers Show details, then Remove from
  // timeline
  await page
    .getByRole("list", { name: "Milestones rows" })
    .getByRole("button", { name, exact: true })
    .click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: "Show details" }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "Remove from timeline" }).click();
});
