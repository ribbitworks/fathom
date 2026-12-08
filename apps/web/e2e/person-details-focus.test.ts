// SPDX-License-Identifier: Apache-2.0

// UI tests of where focus goes as a person's details close on People: back on the person's name.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("engineeringOperationsManager"),
  reducedMotion: "reduce",
});

const closeButton = "Close details";

test("puts focus back on a person's name as their details close", async ({
  page,
}) => {
  // Given a person's details, opened from their row's details button
  await page.goto("/people");
  const row = page
    .getByRole("grid", { name: "People" })
    .getByRole("row")
    .nth(1);
  await row.hover();
  const show = row.getByRole("button", { name: /^Show details of / });
  const name = String(await show.getAttribute("aria-label")).replace(
    "Show details of ",
    "",
  );
  await show.click();
  const close = page.getByRole("button", { name: closeButton });
  await expect(close).toBeVisible();

  // When they are closed
  await close.click();

  // Then focus is on the person's name
  await expect(close).toHaveCount(0);
  await expect(page.locator(":focus")).toContainText(name);
});

test("puts focus on a person's name as their details close, with their row out of view", async ({
  page,
}) => {
  // Given the details of the table's last person, opened with the table at its top
  await page.goto("/people");
  const table = page.getByRole("grid", { name: "People" });
  const focused = page.locator(":focus");
  const first = table.getByRole("gridcell").first();
  await first.focus();
  await page.keyboard.press("Control+End");
  await expect(focused).not.toHaveAttribute(
    "data-record-cell",
    String(await first.getAttribute("data-record-cell")),
  );
  // The last row is the empty row people are added in.
  const emptyRowCell = await focused.getAttribute("id");
  await page.keyboard.press("ArrowUp");
  await expect(focused).not.toHaveId(String(emptyRowCell));
  const recordCell = await focused.getAttribute("data-record-cell");
  const [id] = String(recordCell).split(" ");
  const answer = await page.request.get("/api/people");
  const { people } = (await answer.json()) as {
    people: { id: string; employeeId: string }[];
  };
  const person = people.find((each) => each.id === id);
  if (person === undefined) throw new Error(`No one with id ${String(id)}`);
  await page.goto(`/people?open=${encodeURIComponent(person.employeeId)}`);
  const close = page.getByRole("button", { name: closeButton });
  await expect(close).toBeVisible();

  // When they are closed
  await close.click();

  // Then focus is on their name
  await expect(close).toHaveCount(0);
  await expect(focused).toHaveAttribute(
    "data-record-cell",
    `${String(id)} preferredName`,
  );
});
