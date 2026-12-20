// SPDX-License-Identifier: Apache-2.0

// UI tests that the day after an item keeps its space where the item sits in a flex row, as a feature
// team's lead does in its panel.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  ok,
  send,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

interface Listed {
  id: string;
  name?: string;
  preferredName?: string;
}

const dayLength = 24 * 60 * 60 * 1000;
// A day far enough ahead for a lead to start on it, inside the chart's later days.
const daysAhead = 45;
const laterDay = () =>
  new Date(Date.now() + daysAhead * dayLength).toISOString().slice(0, 10);

test("sets a lead's later day apart from the lead's name", async ({ page }) => {
  // Given the Data pipeline team, drafted to be led by Ava Zemlak from a later day
  await page.goto("/org-chart");
  const { teams } = (await send(page, "GET", "/api/feature-teams")).body as {
    teams: Listed[];
  };
  const { people } = (await send(page, "GET", "/api/people")).body as {
    people: Listed[];
  };
  const team = teams.find(({ name }) => name === "Data pipeline");
  const lead = people.find(
    ({ preferredName }) => preferredName === "Ava Zemlak",
  );
  await ok(
    send(page, "PATCH", `/api/feature-teams/${String(team?.id)}`, {
      leadId: lead?.id,
      from: laterDay(),
    }),
  );

  // When the team's panel shows
  await page.goto(`/org-chart?teams=feature&featureTeam=${String(team?.id)}`);
  const panel = page.getByRole("region", { name: "Data pipeline" });
  const name = panel.getByText("Ava Zemlak", { exact: true }).first();
  const day = panel.getByText(/^from /);
  await expect(day).toBeVisible();

  // Then a space keeps the day apart from the name
  const nameBox = await name.boundingBox();
  const dayBox = await day.boundingBox();
  expect(
    (dayBox?.x ?? 0) - ((nameBox?.x ?? 0) + (nameBox?.width ?? 0)),
  ).toBeGreaterThan(2);
});
