// SPDX-License-Identifier: Apache-2.0

// UI tests of a feature team's drafted change of lead on the Org chart once it is rejected: with the
// drafts applied, the chart, the Feature teams menu and the team's panel all take it back.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

interface TeamDraft {
  changed: string[];
  state: string;
}

test("draws the live lead, unmarked, with the drafts applied once a change of lead is rejected", async ({
  page,
}) => {
  // Given the seeded change of Mobile apps' lead to Atmananda Ganaka, from Sharda Varrier, answered
  // as rejected, so that no decision is left behind
  await page.route(
    ({ pathname }) => pathname === "/api/feature-teams",
    async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const response = await route.fetch();
      const read = (await response.json()) as {
        teams: { draft?: TeamDraft }[];
      };
      return route.fulfill({
        response,
        json: {
          ...read,
          teams: read.teams.map((team) =>
            team.draft?.changed.includes("leadId") === true
              ? { ...team, draft: { ...team.draft, state: "rejected" } }
              : team,
          ),
        },
      });
    },
  );

  // When the chart shows feature teams with the drafts applied
  await page.goto("/org-chart?teams=feature&show=drafts");

  // Then the team hangs under its live lead's card, with no draft's mark
  const leadCard = page
    .locator("div.react-flow__node")
    .filter({ has: page.getByRole("button", { name: "Mobile apps" }) });
  await expect(
    leadCard.getByRole("link", { name: "Sharda Varrier" }),
  ).toBeVisible();
  await expect(leadCard.locator("[class*='_dotPlace_']")).toHaveCount(0);

  // And the Feature teams menu names it unmarked
  await page.getByRole("button", { name: "Feature teams" }).click();
  const item = page.getByRole("menuitem", { name: "Mobile apps", exact: true });
  await expect(item).toBeVisible();

  // And its panel gives the live lead, unmarked
  await item.click();
  const panel = page.getByRole("region", { name: "Mobile apps" });
  await expect(panel.getByText("Feature lead").locator("..")).toHaveText(
    "Feature leadSharda Varrier",
  );
});
