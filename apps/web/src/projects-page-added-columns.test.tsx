// SPDX-License-Identifier: Apache-2.0

// Tests for the columns added to Projects, Customers and Milestones: adding one, its values in the
// table, the details and a New form, and a link to one.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnsOf, lists, newColumn, size } from "./test-feature-columns.tsx";
import {
  addingAnswer,
  changeSetId,
  customer,
  customerId,
  milestone,
  milestoneId,
  newButton,
  openPage,
  plan,
  type Plan,
  project,
  projectId,
  saved,
  sent,
  sidePanel,
} from "./test-projects-page.tsx";
import { chooseIn, recordCell, recordDraft } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const tier = { ...size, name: "Fictional Tier" };
const small = "10000000-0000-4000-8000-0000000000b1";
const region = {
  ...size,
  id: "10000000-0000-4000-8000-0000000000d1",
  name: "Fictional Region",
  type: "text" as const,
  listId: null,
  visibility: "general" as const,
};

type Held = Parameters<typeof project>[0] &
  Parameters<typeof customer>[0] &
  Parameters<typeof milestone>[0];

const tables = [
  {
    table: "projects",
    one: "project",
    id: projectId,
    tab: "/projects?",
    planWith: (held: Held): Partial<Plan> => ({ projects: [project(held)] }),
    changePath: `PUT /api/projects/${projectId}`,
  },
  {
    table: "customers",
    one: "customer",
    id: customerId,
    tab: "/projects?tab=customers&",
    planWith: (held: Held): Partial<Plan> => ({ customers: [customer(held)] }),
    changePath: `PUT /api/customers/${customerId}`,
  },
  {
    table: "milestones",
    one: "milestone",
    id: milestoneId,
    tab: "/projects?tab=milestones&",
    planWith: (held: Held): Partial<Plan> => ({
      projects: [project({ milestones: [milestone(held)] })],
    }),
    changePath: `PUT /api/projects/${projectId}/milestones/${milestoneId}`,
  },
] as const;

const columnsKeys = new Map<string, keyof Plan>([
  ["projects", "projectColumns"],
  ["customers", "customerColumns"],
  ["milestones", "milestoneColumns"],
]);

const withTier = ({ table, planWith }: (typeof tables)[number], held: Held) =>
  plan({
    ...planWith(held),
    [columnsKeys.get(table) as string]: columnsOf([
      { ...tier, table },
      { ...region, table },
    ]),
  });

const planEditor = ["plan:view", "plan:edit", "people:view"];
const openTab = (
  path: string,
  start: Plan,
  more: object = {},
  permissions = planEditor,
) => openPage(path, start, { "GET /api/lists": lists, ...more }, permissions);

describe.each(tables)("the columns added to $table", (one) => {
  const { table, id, tab, changePath } = one;
  const held = { values: { [tier.id]: [small] } };

  it("show each record's value, and save one typed", async () => {
    const start = withTier(one, held);
    const { fetch } = await openTab(tab, start, {
      [changePath]: saved(() => start),
    });
    expect(recordCell(id, tier.id)?.textContent).toContain("Small");

    recordCell(id, region.id)?.focus();
    await userEvent.keyboard("North Sea{Enter}");
    await waitFor(() => {
      expect(sent(fetch, changePath)).toEqual([
        expect.objectContaining({ texts: { [region.id]: "North Sea" } }),
      ]);
    });
  });

  it("are added to by an editor of the plan who sees people", async () => {
    const path = `POST /api/${table}/columns`;
    const { fetch } = await openTab(tab, withTier(one, held), {
      [path]: () =>
        Response.json(
          {
            field: { ...region, table, id: "new", name: "Fictional Score" },
            changeSetId,
          },
          { status: 201 },
        ),
    });
    const dialog = await newColumn();
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Fictional Score",
    );
    await chooseIn(dialog, "Type", "Number");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(sent(fetch, path)).toEqual([
        expect.objectContaining({ name: "Fictional Score", type: "number" }),
      ]);
    });
  });

  it("aren't added to by a role that only reads the plan", async () => {
    await openTab(tab, { ...withTier(one, held), canEdit: false }, {}, [
      "plan:view",
      "people:view",
    ]);
    expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
  });

  it("are filled in as a record is added", async () => {
    const start = withTier(one, held);
    const path = `POST /api/${table}`;
    const { fetch } = await openTab(tab, start, {
      [path]: addingAnswer(() => start),
    });
    await userEvent.click(await newButton(one.one));
    const form = within(
      await screen.findByRole("region", { name: `New ${one.one}` }),
    );
    await userEvent.type(
      form.getByRole("textbox", { name: "Name" }),
      "Fictional Addition",
    );
    if (table === "milestones") {
      await userEvent.type(
        form.getByRole("textbox", { name: "Due" }),
        "20300315",
      );
      await userEvent.click(
        form.getByRole("button", { name: "Change Project" }),
      );
      await userEvent.click(
        await screen.findByRole("option", { name: /Fictional Project/ }),
      );
    }
    await userEvent.type(
      form.getByRole("textbox", { name: "Fictional Region" }),
      "North Sea",
    );
    await userEvent.click(form.getByRole("button", { name: "Add" }));
    await waitFor(() => {
      expect(sent(fetch, path)).toEqual([
        {
          records: [
            expect.objectContaining({
              name: "Fictional Addition",
              texts: { [region.id]: "North Sea" },
            }),
          ],
        },
      ]);
    });
  });

  it("open a link to one with its menu", async () => {
    await openTab(`${tab}column=${tier.id}`, withTier(one, held));
    expect((await screen.findByRole("menu")).textContent).toContain(
      "Fictional Tier",
    );
  });
});

describe.each(tables.filter(({ table }) => table !== "milestones"))(
  "a record's details on $table",
  (one) => {
    it("show its added columns under Columns, live where their draft was rejected", async () => {
      const start = withTier(one, {
        texts: { [region.id]: "Rejected Sea" },
        draft: {
          ...recordDraft({ changed: [region.id], state: "rejected" }),
          live: { values: {}, texts: { [region.id]: "North Sea" } },
        },
      });
      await openTab(`${one.tab}show=drafts&open=${one.id}`, start);
      const columns = await within(sidePanel()).findByRole("region", {
        name: "Columns",
      });
      expect(columns.textContent).toContain("Fictional Tier");
      expect(columns.textContent).toContain("North Sea");
      expect(columns.textContent).not.toContain("Rejected Sea");
    });
  },
);

describe("a project's details", () => {
  it("list its own rows under Details, its dates, then Discussion, before Columns and Milestones", async () => {
    const [projects] = tables;
    await openTab(`/projects?open=${projectId}`, withTier(projects, {}));
    const headings = (await within(sidePanel()).findAllByRole("heading")).map(
      ({ textContent }) => textContent,
    );
    expect(headings.slice(1)).toEqual(["Details", "Columns", "Milestones"]);
    const details = within(sidePanel()).getByRole("region", {
      name: "Details",
    });
    expect(
      within(details)
        .getAllByRole("term")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Name",
      "Project ID",
      "Owner",
      "Customers",
      "Proposals",
      "Features",
      "First milestone",
      "Last milestone",
      "Next delivery",
      "Discussion",
    ]);
  });
});

describe("a customer added from a project's details", () => {
  it("is asked for its added columns", async () => {
    const [, customers] = tables;
    await openTab(`/projects?open=${projectId}`, {
      ...withTier(customers, {}),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Change Customers" }),
    );
    await screen.findByRole("listbox");
    await userEvent.keyboard("Harbour Ferries{Enter}");
    const form = await screen.findByRole("region", { name: "New customer" });
    expect(
      within(form).getByRole("textbox", { name: "Fictional Region" }),
    ).toBeDefined();
  });
});
