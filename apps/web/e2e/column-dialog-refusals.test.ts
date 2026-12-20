// SPDX-License-Identifier: Apache-2.0

// UI tests of where and in what words the column dialog shows the server's refusal: a taken name
// under Name, which takes the focus, the table at its cap at the dialog's foot, a missing permission
// in the server's words, never a schema's words, and a name with a hidden character.

import type { Page } from "@playwright/test";
import { plainTextNeeded, tooManyAddedColumns } from "@fathom/shared";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("productManager") });

// Opens New column on Features with a name typed, its saving answered with the refusal given, and
// returns the dialog and its Name.
async function refusedWith(page: Page, refusal: object, status = 409) {
  await page.route(/\/api\/features\/columns$/u, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status, json: refusal })
      : route.continue(),
  );
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column", exact: true });
  const name = dialog.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("Fictional Tier");
  return { dialog, name };
}

test("shows a name the server refuses as taken under Name, which takes the focus", async ({
  page,
}) => {
  // Given a new column whose name the server answers is taken
  const { dialog, name } = await refusedWith(page, {
    error: "There is already a column with that name",
    worded: true,
    field: "name",
  });

  // When it is added
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then the reason shows under Name, which has the focus
  await expect(dialog.getByText("Another column has that name")).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
});

test("shows the server's refusal at the cap at the dialog's foot, leaving Name as it is", async ({
  page,
}) => {
  // Given a new column the server refuses, as Features holds as many as it may
  const { dialog, name } = await refusedWith(page, {
    error: tooManyAddedColumns("features"),
    worded: true,
  });

  // When it is added
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then the reason shows at the foot, Name isn't marked, and Add column keeps the focus
  await expect(dialog.getByRole("alert")).toHaveText(
    tooManyAddedColumns("features"),
  );
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await expect(
    dialog.getByRole("button", { name: "Add column" }),
  ).toBeFocused();
});

test("shows a missing permission in the server's words when it gives some", async ({
  page,
}) => {
  // Given a new column the server refuses this role, in words of its own
  const { dialog } = await refusedWith(
    page,
    { error: "Fictional Tier needs a class this role can see", worded: true },
    403,
  );

  // When it is added
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then the server's words show at the foot
  await expect(dialog.getByRole("alert")).toHaveText(
    "Fictional Tier needs a class this role can see",
  );
});

test("never shows a schema's words for a refusal the server didn't word", async ({
  page,
}) => {
  // Given a new column the server's schema refuses
  const { dialog } = await refusedWith(
    page,
    { error: "body/name Too big" },
    400,
  );

  // When it is added
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then a plain sentence shows, never the schema's words
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByText("body/name Too big")).toHaveCount(0);
});

test("refuses a name holding a character that turns the words after it round", async ({
  page,
}) => {
  // Given New column on Features, with such a name typed
  const turned = "Due\u202Eetad";
  await page.goto("/features");
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column", exact: true });
  const name = dialog.getByRole("textbox", { name: "Name", exact: true });
  await name.fill(turned);

  // When it is added
  await dialog.getByRole("button", { name: "Add column" }).click();

  // Then the reason shows under Name, and the dialog stays open
  await expect(dialog.getByText(plainTextNeeded)).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
});
