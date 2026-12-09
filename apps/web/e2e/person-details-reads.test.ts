// SPDX-License-Identifier: Apache-2.0

// UI tests of what People reads as it opens on a person's details.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { readsSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// What a person's details read that the page beside them reads too.
const sharedReads = [
  "/api/people",
  "/api/lists",
  "/api/org-chart",
  "/api/feature-teams",
  "/api/projects",
  "/api/effort-conversions",
];

test("reads nothing the page read as it opens on a person's details", async ({
  page,
}) => {
  // Given People opened on a person's details
  const employeeId = "E10002";
  const answer = await page.request.get("/api/people");
  const { people } = (await answer.json()) as {
    people: { preferredName: string; employeeId: string }[];
  };
  const person = people.find((each) => each.employeeId === employeeId);
  if (person === undefined) throw new Error(`No one with ID ${employeeId}`);
  const reads = readsSent(page);
  await page.goto(`/people?open=${employeeId}`);

  // When the details show, and the page has settled: a read again comes a moment after the first
  await expect(
    page.getByRole("heading", { name: person.preferredName }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Then none is read twice
  const readTwice = sharedReads.filter(
    (path) => reads.filter((read) => read === path).length > 1,
  );
  expect(readTwice).toEqual([]);
});
