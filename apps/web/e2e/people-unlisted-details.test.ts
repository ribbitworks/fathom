// SPDX-License-Identifier: Apache-2.0

// UI tests of the details of someone People doesn't list on the chosen day: where focus goes once
// they close.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("puts focus in the table when the details of someone the day doesn't list are closed", async ({
  page,
}) => {
  // Given the Engineering Director on People, on the day after someone's end date, with their
  // details open
  await page.goto("/people");
  const response = await page.request.get("/api/people");
  const { people } = (await response.json()) as {
    people: { employeeId: string; endDate?: string | null }[];
  };
  const leaver = people.find(
    (one): one is { employeeId: string; endDate: string } =>
      typeof one.endDate === "string",
  );
  expect(leaver).toBeDefined();
  const dayAfter = new Date(`${String(leaver?.endDate)}T00:00:00Z`);
  dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
  await page.goto(
    `/people?open=${String(leaver?.employeeId)}&day=${dayAfter.toISOString().slice(0, 10)}`,
  );
  const table = page.getByRole("grid", { name: "People" });
  const close = page.getByRole("button", { name: "Close details" });
  await expect(close).toBeVisible();
  await expect(
    table.getByRole("gridcell", { name: String(leaver?.employeeId) }),
  ).toHaveCount(0);

  // When the details are closed
  await close.click();

  // Then focus is in People's table
  await expect(table.locator("[role=gridcell]:focus")).toHaveCount(1);
});
