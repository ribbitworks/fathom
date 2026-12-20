// SPDX-License-Identifier: Apache-2.0

// UI tests of Add activity in a project's details: New activity opens stacked under them on the same
// page, with the project set and the cursor in Name, closing it puts focus back on Add activity, and
// a Start that isn't a month is refused under it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { projectDetails } from "./test-projects.ts";
import { changesSent } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

test("opens New activity under a project's details, with the project set, then puts focus back on Add activity", async ({
  page,
}) => {
  // Given Crane Control's details on Projects
  const details = await projectDetails(page, "Crane Control");
  const add = details.getByRole("button", { name: "Add activity" });

  // When Add activity is selected
  await add.click();

  // Then New activity opens under the details, on Projects, with the project set and the cursor in
  // Name
  const form = page.getByRole("region", { name: "New activity" });
  await expect(form).toBeVisible();
  await expect(details).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/projects");
  await expect(form).toContainText("P-2001 Crane Control");
  await expect(form.getByRole("textbox", { name: "Name" })).toBeFocused();

  // And Cancel, with nothing typed, closes it without asking, focus back on Add activity
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(add).toBeFocused();
});

test("refuses a Start that isn't a month under it, then adds the activity with its Start", async ({
  page,
}) => {
  // Given New activity, opened from Crane Control's details, named
  const details = await projectDetails(page, "Crane Control");
  await details.getByRole("button", { name: "Add activity" }).click();
  const form = page.getByRole("region", { name: "New activity" });
  await form.getByRole("textbox", { name: "Name" }).fill("Fictional Survey");
  const changes = changesSent(page);

  // When a Start that isn't a month is added
  const start = form.getByRole("textbox", { name: "Start" });
  await start.fill("2027-13");
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then the reason shows under Start, which has the focus, and nothing is sent
  await expect(
    form.getByText("Type a month for Start, such as 2027-03."),
  ).toBeVisible();
  await expect(start).toBeFocused();
  expect(changes).toEqual([]);

  // And a month typed instead is added, shown in its row on Activities
  await start.fill("2027-04");
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await details.getByRole("button", { name: "Fictional Survey" }).click();
  await expect(
    page.getByRole("row", { name: /^Fictional Survey/ }),
  ).toContainText("Apr 2027");
});
