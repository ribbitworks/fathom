// SPDX-License-Identifier: Apache-2.0

// UI tests of a dialog refusing Save: focus goes into the field the reason is under.

import { plainTextNeeded } from "@fathom/shared";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent } from "./test-requests.ts";
import { openDetailsOf } from "./test-details.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

test("puts focus in Name when a new list is created without one, saving nothing", async ({
  page,
}) => {
  // Given the Engineering Director on Lists, with the New list dialog open
  await page.goto("/lists");
  const changes = changesSent(page);
  await page.getByRole("button", { name: "New list" }).click();
  const dialog = page.getByRole("dialog", { name: "New list" });
  const name = dialog.getByRole("textbox", { name: "Name" });

  // When the list is created with no name
  await dialog.getByRole("button", { name: "Create list" }).click();

  // Then the reason shows under Name, which has the focus
  await expect(dialog.getByText("Name needed")).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();

  // And the dialog stays open, with nothing sent to be saved
  await expect(dialog).toBeVisible();
  expect(changes).toEqual([]);
});

test("puts focus in Name when a new list's name holds a hidden character, saving nothing", async ({
  page,
}) => {
  // Given the Engineering Director on Lists, with the New list dialog open
  await page.goto("/lists");
  const changes = changesSent(page);
  await page.getByRole("button", { name: "New list" }).click();
  const dialog = page.getByRole("dialog", { name: "New list" });
  const name = dialog.getByRole("textbox", { name: "Name" });

  // When the list is created with a name holding a character that turns the words after it round
  await name.fill("Fictional\u202Eetad");
  await dialog.getByRole("button", { name: "Create list" }).click();

  // Then the reason shows under Name, which has the focus
  await expect(dialog.getByText(plainTextNeeded)).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();

  // And the dialog stays open, with nothing sent to be saved
  await expect(dialog).toBeVisible();
  expect(changes).toEqual([]);
});

test("puts focus in Schedule when a new release is made without one, saving nothing", async ({
  page,
}) => {
  // Given the Engineering Director on Releases, with the New release dialog open
  await page.goto("/releases");
  await page.getByRole("tab", { name: "Releases" }).click();
  const changes = changesSent(page);
  await page.getByRole("button", { name: "New release" }).click();
  const dialog = page.getByRole("dialog", { name: "New release" });
  const schedule = dialog.getByRole("combobox", { name: "Schedule" });

  // When it is made with a name but no schedule
  await dialog.getByRole("textbox", { name: "Name" }).fill("Fictional Two");
  await dialog.getByRole("button", { name: "Make release" }).click();

  // Then the reason shows under Schedule, which has the focus, its list shut
  await expect(dialog.getByText("Choose a schedule.")).toBeVisible();
  await expect(schedule).toHaveAttribute("aria-invalid", "true");
  await expect(schedule).toBeFocused();
  await expect(schedule).toHaveAttribute("aria-expanded", "false");

  // And the dialog stays open, with nothing sent to be saved
  await expect(dialog).toBeVisible();
  expect(changes).toEqual([]);
});

test("puts focus in Names when a schedule's cycles are changed without them, saving nothing", async ({
  page,
}) => {
  // Given the Engineering Director with Field Apps' cycles dialog open
  await page.goto("/releases");
  await page.getByRole("tab", { name: "Schedules" }).click();
  await openDetailsOf(page, "Field Apps");
  const changes = changesSent(page);
  await page.getByRole("button", { name: "Change Name pattern" }).click();
  const dialog = page.getByRole("dialog");
  const names = dialog.getByRole("textbox", { name: "Names" });

  // When the cycles are changed with Names emptied
  await names.fill("");
  await dialog.getByRole("button", { name: "Change cycles" }).click();

  // Then the reason shows under Names, which has the focus
  await expect(dialog.getByText("Names needed")).toBeVisible();
  await expect(names).toHaveAttribute("aria-invalid", "true");
  await expect(names).toBeFocused();

  // And the dialog stays open, with nothing sent to be saved
  await expect(dialog).toBeVisible();
  expect(changes).toEqual([]);
});

test.describe("an account named as another", () => {
  test.use({ storageState: signedInAs("fathomAdministrator") });

  test("puts the refusal under Name, with focus in it, creating no account", async ({
    page,
  }) => {
    // Given the Administrator's New account dialog, with another account's name in another case
    await page.goto("/accounts");
    await page.getByRole("button", { name: "New account" }).click();
    const dialog = page.getByRole("dialog", { name: "New account" });
    const name = dialog.getByRole("textbox", { name: "Name" });
    await name.fill("product manager");
    const email = `fictional.namesake.${String(Date.now())}@example.test`;
    await dialog.getByRole("textbox", { name: "Email address" }).fill(email);

    // When the account is created
    await dialog.getByRole("button", { name: "Create account" }).click();

    // Then the reason shows under Name, which has the focus, and the dialog stays open
    await expect(
      dialog.getByText("Another account has that name."),
    ).toBeVisible();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toBeFocused();
    await expect(dialog).toBeVisible();

    // And no account was made
    const listed = (await (await page.request.get("/api/accounts")).json()) as {
      accounts: { email: string }[];
    };
    expect(listed.accounts.map((account) => account.email)).not.toContain(
      email,
    );
  });

  test("puts the refusal of another account's email address under Email address, with focus in it", async ({
    page,
  }) => {
    // Given New account, with another account's email address
    await page.goto("/accounts");
    await page.getByRole("button", { name: "New account" }).click();
    const dialog = page.getByRole("dialog", { name: "New account" });
    const name = `Fictional Namesake ${String(Date.now())}`;
    await dialog.getByRole("textbox", { name: "Name" }).fill(name);
    const email = dialog.getByRole("textbox", { name: "Email address" });
    await email.fill("product.manager@fathom.test");

    // When the account is created
    await dialog.getByRole("button", { name: "Create account" }).click();

    // Then the reason shows under Email address, which has the focus, and the dialog stays open
    await expect(
      dialog.getByText("An account with this email address already exists."),
    ).toBeVisible();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(email).toBeFocused();

    // And no account was made
    const listed = (await (await page.request.get("/api/accounts")).json()) as {
      accounts: { name: string }[];
    };
    expect(listed.accounts.map((account) => account.name)).not.toContain(name);
  });
});
