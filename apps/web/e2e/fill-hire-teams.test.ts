// SPDX-License-Identifier: Apache-2.0

// UI tests of filling a planned hire on feature teams from People: the team its person leads, a
// required amount of work saved in the unit chosen, a hire with allocations, and a team's draft
// refusing the fill, keeping what was entered and where focus was, and a fill on the first click once
// its refused fields are put right. Each test leaves no change behind.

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

// A planned hire on People: the name the chart gives it, and what finds it alone in the search box.
interface FoundHire {
  name: string;
  searched: string;
}

// The seeded open hire, Data engineer, past its target month, that leads Field tools until the
// planned manager does, with no allocations, found by its requisition, since others share the
// words of its name.
const leadingHire = async (page: Page): Promise<FoundHire> => {
  const { people } = (await send(page, "GET", "/api/people")).body as {
    people: { id: string; employeeId: string; teamsCarried?: unknown[] }[];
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
  return {
    name: String(hire?.preferredName),
    searched: String(people.find(({ id }) => id === hire?.id)?.employeeId),
  };
};

// A seeded planned hire with allocations and no draft, made open to hire, by the name the chart
// gives it.
const allocatedHire = async (page: Page): Promise<string> => {
  const read = async <Body>(path: string) =>
    (await send(page, "GET", path)).body as Body;
  const { allocations } = await read<{
    allocations: { plannedHireId: string | null }[];
  }>("/api/allocations");
  const { lists } = await read<{
    lists: { builtIn?: string; choices: { id: string; meaning?: string }[] }[];
  }>("/api/lists");
  const { people } = await read<{
    people: { id: string; draft?: unknown }[];
  }>("/api/people");
  const chart = await read<{
    people: { id: string; preferredName: string }[];
  }>("/api/org-chart");
  const allocated = new Set(
    allocations.flatMap(({ plannedHireId }) => plannedHireId ?? []),
  );
  const hire = people.find(
    ({ id, draft }) => allocated.has(id) && draft === undefined,
  );
  const open = lists
    .find(({ builtIn }) => builtIn === "hiring-states")
    ?.choices.find(({ meaning }) => meaning === "open");
  const opened = await send(
    page,
    "PATCH",
    `/api/planned-hires/${String(hire?.id)}`,
    { stateId: open?.id },
  );
  expect(opened.ok, JSON.stringify(opened.body)).toBe(true);
  return String(chart.people.find(({ id }) => id === hire?.id)?.preferredName);
};

const openFill = async (page: Page, hireFound = leadingHire) => {
  await page.goto("/people");
  const { name, searched } = await hireFound(page);
  await page.getByRole("textbox", { name: "Search people" }).fill(searched);
  await page.getByRole("button", { name: `Fill ${name}`, exact: true }).click();
  return page.getByRole("region", { name: "Fill planned hire" });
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

test("saves the fill of a planned hire with allocations", async ({ page }) => {
  // Given the fill form of a planned hire with an allocation, opened once the hire is open to hire
  await page.goto("/people");
  const name = await allocatedHire(page);
  const form = await openFill(page, () =>
    Promise.resolve({ name, searched: name }),
  );

  // When the hire is filled
  await form.getByRole("textbox", { name: "Name" }).fill("Fictional Joiner");
  await form.getByRole("textbox", { name: "ID" }).fill("EMP-9304");
  // The seed drafts renaming Level to Grade and requiring it, which this hire has no value in.
  await form.getByRole("button", { name: /^Change (Grade|Level)$/u }).click();
  await page.getByRole("listbox").getByRole("option").first().click();
  await form.getByRole("button", { name: "Fill", exact: true }).click();

  // Then the form closes on the person, drafted, with no refusal
  await expect(form).toHaveCount(0);
  await expect(privateLink(page)).toBeVisible();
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
  // And focus stays where it was, in ID
  await expect(form.getByRole("textbox", { name: "ID" })).toBeFocused();
});

test("fills on the first click once its refused fields are put right", async ({
  page,
}) => {
  // Given the fill form, refused with Name and ID empty
  const form = await openFill(page);
  const fill = form.getByRole("button", { name: "Fill", exact: true });
  await fill.click();
  await expect(form.getByText("ID needed")).toBeVisible();

  // When both are typed, and Fill clicked low down, where leaving ID would move it from
  await form.getByRole("textbox", { name: "Name" }).fill("Fictional Joiner");
  await form.getByRole("textbox", { name: "ID" }).fill("EMP-9303");
  const box = await fill.boundingBox();
  await fill.click({
    position: { x: (box?.width ?? 0) / 2, y: (box?.height ?? 0) - 2 },
  });

  // Then the form closes on the person, drafted
  await expect(form).toHaveCount(0);
  await expect(privateLink(page)).toBeVisible();
});
