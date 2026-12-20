// SPDX-License-Identifier: Apache-2.0

// UI tests of a New form refusing a value, stacked under a record's details or on its own page: the
// reason under the field, focus in it, nothing saved, and Add and Cancel acting on the first click.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { answeredAt, changesSent, personWhere, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

// Opens Fleet Tracking Bid's details, then its Customers picker's New customer form, named by what
// was typed, if anything. Panels are regions beside the page, and dialogs covering a narrow screen.
async function newCustomerFromBid(
  page: Page,
  typed: string,
  role: "region" | "dialog" = "region",
) {
  await page.goto("/projects?tab=proposals");
  const plan = (await send(page, "GET", "/api/projects")).body as {
    proposals: { id: string; name: string }[];
  };
  const bidId = plan.proposals.find(
    ({ name }) => name === "Fleet Tracking Bid",
  )?.id;
  await page.goto(`/projects?tab=proposals&open=${String(bidId)}`);
  const details = page.getByRole(role, { name: /Fleet Tracking Bid/ });
  await details.getByText("Customers", { exact: true }).click();
  await details.getByRole("textbox", { name: "Customers" }).fill(typed);
  await page
    .getByRole("option", {
      name: typed === "" ? "New customer" : `New customer “${typed}”`,
    })
    .click();
  const form = page.getByRole(role, { name: "New customer" });
  return { details, form, name: form.getByRole("textbox", { name: "Name" }) };
}

async function customersNamed(page: Page, name: string) {
  const plan = (await send(page, "GET", "/api/projects")).body as {
    customers: { name: string }[];
  };
  return plan.customers.filter((one) => one.name === name).length;
}

test("the stacked form refuses a Name emptied with its ×, keeping focus in it and saving nothing", async ({
  page,
}) => {
  // Given the New customer form stacked under a proposal's details, its Name filled in
  const { form, name } = await newCustomerFromBid(page, "Fictional Depot");
  const changes = changesSent(page);

  // When Name is emptied with its ×, focus is in it
  await form.getByRole("button", { name: "Clear Name" }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("");

  // And when Add is selected, it is refused under Name, with focus in it
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(name).toHaveAccessibleDescription(/Name needed/);
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expect(form).toBeVisible();

  // Then nothing was sent to be saved
  expect(changes).toEqual([]);
  expect(await customersNamed(page, "Fictional Depot")).toBe(0);
});

test("the stacked form names a taken name under Name, with focus in it, and adds at the first click once it is changed", async ({
  page,
}) => {
  // Given the New customer form, named as a customer already is
  const { form, name } = await newCustomerFromBid(page, "Marlow City Transit");
  const reason = "Another customer has that name.";

  // When Add is selected, the server's refusal is under Name, not in a notification
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(name).toHaveAccessibleDescription(new RegExp(reason));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expect(page.getByText(reason)).toHaveCount(1);
  expect(await customersNamed(page, "Marlow City Transit")).toBe(1);

  // And when a new name is typed, leaving it takes the reason away, which moves Add up; one click
  // on Add still adds the customer
  await name.fill("Fictional Harbour Works");
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(form).toBeHidden();
  expect(await customersNamed(page, "Fictional Harbour Works")).toBe(1);
});

test("Cancel asks before discarding a name typed, and Keep adding puts focus back in it", async ({
  page,
}) => {
  const { form, name } = await newCustomerFromBid(page, "Fictional Pier");
  await name.fill("Fictional Pier Two");
  await form.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Keep adding" }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("Fictional Pier Two");
});

test("Cancel asks before discarding the name typed into the picker, though left as it opened", async ({
  page,
}) => {
  const { form } = await newCustomerFromBid(page, "Fictional Pier");
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("dialog", { name: "Discard the new customer?" }),
  ).toBeVisible();
});

test("Cancel closes a form opened with nothing typed, whose Description was typed and emptied again, without asking", async ({
  page,
}) => {
  const { form } = await newCustomerFromBid(page, "");
  const description = form.getByRole("textbox", { name: "Description" });
  await description.fill("Fictional ferries");
  await description.press("Tab");
  await description.fill("");
  await description.press("Tab");
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the page's own New proposal names a taken name under Name, with focus in it, saving nothing", async ({
  page,
}) => {
  // Given the New proposal form on Projects
  await page.goto("/projects?tab=proposals");
  await page.getByRole("button", { name: "New proposal" }).click();
  const form = page.getByRole("region", { name: "New proposal" });
  const name = form.getByRole("textbox", { name: "Name" });

  // When it is named as a proposal already is, and added
  await name.fill("Fleet Tracking Bid");
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then the form opens again with the server's refusal under Name, with focus in it
  const reason = "Another proposal has that name.";
  await expect(name).toHaveAccessibleDescription(new RegExp(reason));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expect(page.getByText(reason)).toHaveCount(1);
  await expect(form).toBeVisible();
});

test.describe("as the Engineering Operations Manager", () => {
  test.use({ storageState: signedInAs("engineeringOperationsManager") });

  for (const { kind, state, path, required, width, height, role } of [
    {
      kind: "person",
      state: "Hired",
      path: "/api/people",
      // The seed drafts renaming Level to Grade, and requiring it.
      required: [/^Change Position$/u, /^Change (Grade|Level)$/u],
    },
    {
      kind: "planned hire",
      state: "Request to hire",
      path: "/api/planned-hires",
      required: [/^Change Position$/u],
    },
  ].flatMap((form) => [
    { ...form, width: 1440, height: 900, role: "region" as const },
    // Short enough that ID starts below what the form shows.
    { ...form, width: 760, height: 200, role: "dialog" as const },
  ])) {
    test(`New ${kind}, ${String(width)} pixels wide, names an ID taken since the page was read under ID, with focus in it, saving nothing`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });

      // Given a new record filled in, whose ID someone has by the time the server reads it
      await page.goto("/people");
      const { employeeId: taken } = await personWhere(page, () => true);
      const entered = "EMP-FICTIONAL";
      await page.route(`**${path}`, (route) =>
        route.continue({
          postData: route.request().postData()?.replace(entered, taken),
        }),
      );
      await page.getByRole("button", { name: "New person" }).click();
      await page
        .getByRole(role, { name: "New person" })
        .getByRole("button", { name: "Change State" })
        .click();
      await page.getByRole("option", { name: state, exact: true }).click();
      const form = page.getByRole(role, { name: `New ${kind}` });
      const id = form.getByRole("textbox", { name: "ID", exact: true });
      await form
        .getByRole("textbox", { name: "Name", exact: true })
        .fill("Fictional Arrival");
      await id.fill(entered);
      for (const name of required) {
        await form.getByRole("button", { name }).click();
        await page.getByRole("listbox").getByRole("option").first().click();
      }

      // When it is added
      const answered = answeredAt(page, path);
      await form.getByRole("button", { name: "Add", exact: true }).click();
      expect((await answered).status()).toBe(409);

      // Then the form opens again with the server's refusal under ID alone, with focus in it
      const reason = "Someone already has that ID.";
      await expect(id).toBeFocused();
      await expect(id).toBeInViewport({ ratio: 1 });
      await expect(id).toHaveAccessibleDescription(new RegExp(reason));
      await expect(id).toHaveAttribute("aria-invalid", "true");
      await expect(id).toHaveValue(entered);
      await expect(page.getByText(reason)).toHaveCount(1);
    });
  }
});

test.describe("on a narrow screen", () => {
  test.use({ viewport: { width: 760, height: 900 } });

  test("the stacked form covers the details, and adding the customer shows them again with it", async ({
    page,
  }) => {
    // Given a proposal's details covering the screen, New customer chosen from its Customers picker
    const { details, form, name } = await newCustomerFromBid(
      page,
      "Fictional Quay",
      "dialog",
    );

    // Then the form covers the details, with the cursor in Name
    await expect(form).toBeVisible();
    await expect(details).toBeHidden();
    await expect(name).toBeFocused();

    // And when it is added, the details show again, the customer among their Customers, with focus
    // back on their Customers row
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(details).toBeVisible();
    await expect(
      details.getByText("Fictional Quay", { exact: true }),
    ).toBeVisible();
    await expect(
      details.getByRole("button", { name: "Change Customers" }),
    ).toBeFocused();
  });
});
