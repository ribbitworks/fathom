// SPDX-License-Identifier: Apache-2.0

// UI tests of a colour chosen in New feature and New activity: offered to those who may choose it,
// after Feature team, and saved with the draft that adds the record.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { settleChangesSince, unpublishedKeys } from "./test-requests.ts";

const labelsIn = async (panel: ReturnType<Page["getByRole"]>) =>
  (await panel.locator("dt").allInnerTexts()).map((label) => label.trim());

// Names a record in its New panel, checks its Colour reads None with no team, and chooses Teal.
async function chooseTeal(page: Page, one: string) {
  const name = `Fictional Coloured ${String(Date.now())}`;
  const panel = page.getByRole("region", { name: `New ${one}` });
  await panel.getByRole("textbox", { name: "Name" }).fill(name);
  await expect(panel.locator('dt:text-is("Colour") + dd')).toHaveText("None");
  await panel.getByRole("button", { name: "Change Colour" }).click();
  await page.getByRole("option", { name: "Teal" }).click();
  return { panel, name };
}

test.describe("as the Feature Lead", () => {
  test.use({ storageState: signedInAs("featureLead") });

  test("adds a feature with a colour chosen in New feature, after Feature team", async ({
    page,
  }) => {
    // Given the Feature Lead's changes noted
    const noted = await unpublishedKeys(page);

    // When a feature is added with Teal chosen in New feature
    await page.goto("/features");
    await page.getByRole("button", { name: "New feature" }).click();
    const { panel, name } = await chooseTeal(page, "feature");
    const labels = await labelsIn(panel);
    expect(labels.indexOf("Colour")).toBe(labels.indexOf("Feature team") + 1);
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel).toHaveCount(0);

    // Then the drafted feature has Teal as its colour
    const answer = await page.request.get("/api/projects");
    const { features } = (await answer.json()) as {
      features: { name: string; colour: string | null }[];
    };
    expect(features.find((feature) => feature.name === name)?.colour).toBe(
      "teal",
    );
    expect(await settleChangesSince(page, noted, "discard")).toBe(true);
  });
});

test.describe("as the Product Manager", () => {
  test.use({ storageState: signedInAs("productManager") });

  test("leaves Colour out of New feature", async ({ page }) => {
    // Given the Product Manager on Features
    await page.goto("/features");

    // Then New feature has no Colour
    await page.getByRole("button", { name: "New feature" }).click();
    const panel = page.getByRole("region", { name: "New feature" });
    await expect(panel.getByRole("textbox", { name: "Name" })).toBeVisible();
    await expect(panel.getByText("Colour", { exact: true })).toHaveCount(0);
  });

  test("adds an activity with a colour chosen in New activity", async ({
    page,
  }) => {
    // Given the Product Manager's changes noted
    const noted = await unpublishedKeys(page);

    // When an activity is added to Crane Control with Teal chosen in New activity
    await page.goto("/projects");
    const craneId = await page.evaluate(async () => {
      const plan = (await (await fetch("/api/projects")).json()) as {
        projects: { id: string; name: string }[];
      };
      return plan.projects.find(({ name }) => name === "Crane Control")?.id;
    });
    await page.goto(`/projects?open=${String(craneId)}`);
    await page
      .getByRole("region", { name: /Crane Control/ })
      .getByRole("button", { name: "Add activity" })
      .click();
    const { panel, name } = await chooseTeal(page, "activity");
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel).toHaveCount(0);

    // Then the drafted activity has Teal as its colour
    const answer = await page.request.get("/api/projects");
    const { activities } = (await answer.json()) as {
      activities: { name: string; colour: string | null }[];
    };
    expect(activities.find((activity) => activity.name === name)?.colour).toBe(
      "teal",
    );
    expect(await settleChangesSince(page, noted, "discard")).toBe(true);
  });
});
