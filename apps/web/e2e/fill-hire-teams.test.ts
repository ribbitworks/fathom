// SPDX-License-Identifier: Apache-2.0

// UI tests of filling a planned hire that leads a feature team from its details on People: the
// team its person leads, a required amount of work saved in the unit chosen, and a team's draft refusing the
// fill, keeping what was entered. Each test leaves no change behind.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  privateLink,
  send,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// Whatever a test drafted is discarded, however it ended, and nothing else, so the account's
// seeded changes stay for the tests after it.
let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

// The seeded open hire, Data engineer, past its target month, that leads Field tools until the
// planned manager does, with no allocations, by the name the chart gives it.
const leadingHire = async (page: Page): Promise<string> => {
  const { people } = (await send(page, "GET", "/api/people")).body as {
    people: { id: string; teamsCarried?: unknown[] }[];
  };
  const chart = (await send(page, "GET", "/api/org-chart")).body as {
    people: { id: string; preferredName: string }[];
  };
  const leading = new Set(
    people.flatMap(({ id, teamsCarried = [] }) =>
      teamsCarried.length > 0 ? [id] : [],
    ),
  );
  const hire = chart.people.find(
    ({ id, preferredName }) =>
      leading.has(id) && preferredName.startsWith("Data engineer"),
  );
  return String(hire?.preferredName);
};

const openFill = async (page: Page) => {
  await page.goto("/people");
  const name = await leadingHire(page);
  await page.getByRole("textbox", { name: "Search people" }).fill(name);
  await page.getByRole("button", { name: `Fill ${name}`, exact: true }).click();
  return page.getByRole("region", { name: "Fill this planned hire" });
};

// A row of the form, by its label.
const row = (form: ReturnType<Page["getByRole"]>, label: string) =>
  form
    .getByRole("term")
    .getByText(label, { exact: true })
    .locator("xpath=ancestor::*[dt][1]");

// The first day of next month, before the planned manager takes Field tools over, in the two forms
// the form takes and shows.
const nextMonth = (() => {
  const now = new Date();
  const year =
    now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
  const month = (now.getMonth() + 1) % 12;
  const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return {
    typed: `${String(year)}-${String(month + 1).padStart(2, "0")}-01`,
    shown: `${String(names.at(month))} 1, ${String(year)}`,
  };
})();

test("names the team the hire's person leads, from the start entered, and saves the fill", async ({
  page,
}) => {
  // Given the fill form of a planned hire leading Field tools
  const form = await openFill(page);
  // Then the team is listed as led from today, which goes unsaid, and joined by no allocation
  await expect(row(form, "Leads")).toHaveText("LeadsField tools");
  await expect(row(form, "Feature teams")).toHaveCount(0);

  // When a later start is entered
  const start = form.getByRole("textbox", { name: "Start" });
  await start.fill(nextMonth.typed);
  await start.press("Tab");

  // Then the person leads it from that day
  await expect(row(form, "Leads")).toContainText(
    `Field tools from ${nextMonth.shown}`,
  );

  // When the fill is saved
  await form.getByRole("textbox", { name: "Name" }).fill("Fictional Joiner");
  await form.getByRole("textbox", { name: "ID" }).fill("EMP-9301");
  await form.getByRole("button", { name: "Fill", exact: true }).click();

  // Then the form closes on the person, drafted
  await expect(form).toHaveCount(0);
  await expect(privateLink(page)).toBeVisible();
});

test("asks for a required amount of work, saving it in the unit chosen beside it", async ({
  page,
}) => {
  // Given a required Effort column the hire has no value in, marked required only as the page reads
  // it, since the server refuses one while anyone has no value
  await page.goto("/people");
  const name = `Fictional Handover ${String(Date.now())}`;
  const column = await send(page, "POST", "/api/people/columns", {
    name,
    type: "effort",
    visibility: "general",
    required: false,
  });
  expect(column.ok, JSON.stringify(column.body)).toBe(true);
  await page.route(
    ({ pathname }) => pathname === "/api/people",
    async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const response = await route.fetch();
      const people = (await response.json()) as { fields: { name: string }[] };
      return route.fulfill({
        response,
        json: {
          ...people,
          fields: people.fields.map((field) =>
            field.name === name ? { ...field, required: true } : field,
          ),
        },
      });
    },
  );
  const form = await openFill(page);

  // When 2 is typed once person-days are chosen beside it, and the hire filled
  await form
    .getByRole("combobox", { name: `${name} unit` })
    .selectOption("person-days");
  await form.getByRole("textbox", { name: `${name} in person-days` }).fill("2");
  await form
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Fictional Joiner");
  await form.getByRole("textbox", { name: "ID", exact: true }).fill("EMP-9303");
  await form.getByRole("button", { name: "Fill", exact: true }).click();

  // Then the new person's details give 16 hours
  await expect(
    page
      .getByRole("region", { name: "Fictional Joiner" })
      .getByText("16 hours", { exact: true }),
  ).toBeVisible();
});

test("refuses the fill while a draft changes the hire's team, keeping what was entered", async ({
  page,
}) => {
  // Given a draft renaming Field tools
  await page.goto("/people");
  const teams = (await send(page, "GET", "/api/feature-teams")).body as {
    teams: { id: string; name: string }[];
  };
  const team = teams.teams.find(({ name }) => name === "Field tools");
  expect(
    (
      await send(page, "PATCH", `/api/feature-teams/${String(team?.id)}`, {
        name: "Fictional field tools",
      })
    ).ok,
  ).toBe(true);

  // When the hire leading it is filled
  const form = await openFill(page);
  await form.getByRole("textbox", { name: "Name" }).fill("Fictional Joiner");
  await form.getByRole("textbox", { name: "ID" }).fill("EMP-9302");
  await form.getByRole("button", { name: "Fill", exact: true }).click();

  // Then a notification gives the reason, and the form keeps what was entered
  await expect(
    page.getByText(
      "A draft of a feature team this planned hire leads, or one making it a lead, is waiting. Approve or discard it before filling the hire.",
    ),
  ).toBeVisible();
  await expect(form.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Fictional Joiner",
  );
});
