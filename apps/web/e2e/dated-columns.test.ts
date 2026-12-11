// SPDX-License-Identifier: Apache-2.0

// UI tests of People's columns that change over time: New column sends Changes over time as ticked,
// and a change to such a column on a later day is sent with that day.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// The first day of the month after next, always later than today.
const later = (() => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1))
    .toISOString()
    .slice(0, 10);
})();

// What a run drafted, discarded so no run leaves a column or a change behind.
const made: { personId?: string; fieldId?: string } = {};

test.afterEach(async ({ page }) => {
  const { personId, fieldId } = made;
  delete made.personId;
  delete made.fieldId;
  for (const path of [
    ...(personId === undefined ? [] : [`/api/people/${personId}/draft`]),
    ...(fieldId === undefined ? [] : [`/api/people/columns/${fieldId}/draft`]),
  ]) {
    const answer = await send(page, "DELETE", path);
    expect
      .soft(answer.ok, `${path}: ${JSON.stringify(answer.body)}`)
      .toBe(true);
  }
});

test("adds a column that changes over time, as Changes over time starts ticked", async ({
  page,
}) => {
  // Given the New column dialog on People
  await page.goto("/people");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog
    .getByRole("textbox", { name: "Name", exact: true })
    .fill(`Fictional Desk ${String(Date.now())}`);

  // When the column is added with Changes over time as it starts
  await expect(
    dialog.getByRole("checkbox", { name: "Changes over time" }),
  ).toBeChecked();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const answer = await saved;

  // Then it is sent, and made, as changing over time
  expect(answer.request().postDataJSON()).toMatchObject({ dated: true });
  const { field } = (await answer.json()) as {
    field: { id: string; dated: boolean };
  };
  made.fieldId = field.id;
  expect(field.dated).toBe(true);
  await expect(dialog).toHaveCount(0);
});

test("sends a change to a column that changes over time on a later day with that day", async ({
  page,
}) => {
  // Given People on a later day, with the seeded Site column
  await page.goto(`/people?day=${later}`);
  const people = await send(page, "GET", "/api/people");
  const { fields } = people.body as { fields: { id: string; name: string }[] };
  const site = fields.find(({ name }) => name === "Site") as { id: string };
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const cell = page.locator(`[id^="cell-"][id$="-${site.id}"]`).first();
  const now = await cell.textContent();

  // When another site is chosen in the person's Site cell
  await cell.click();
  await page.keyboard.press("Enter");
  const sent = page.waitForRequest(
    (request) =>
      request.method() === "PATCH" &&
      new URL(request.url()).pathname.startsWith("/api/people/"),
  );
  await page
    .getByRole("option", {
      name: now?.includes("Ashgrove") === true ? "Corran Quay" : "Ashgrove",
    })
    .click();
  const request = await sent;
  made.personId = new URL(request.url()).pathname.split("/").at(-1) as string;

  // Then the change is sent dated from that day, and saved
  expect(request.postDataJSON()).toMatchObject({
    valuesFrom: { [site.id]: later },
  });
  expect((await request.response())?.ok()).toBe(true);
});
