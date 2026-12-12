// SPDX-License-Identifier: Apache-2.0

// Tests for the columns added to Proposals: who may add them, their values in the table, the
// details panel and New proposal, and a link to one.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chooseIn } from "./test-support.tsx";
import {
  addingAnswer,
  changeSetId,
  newButton,
  newId,
  openPage,
  plan,
  proposal,
  proposalId,
  sent,
  sidePanel,
} from "./test-projects-page.tsx";
import { columnsOf, lists, newColumn, size } from "./test-feature-columns.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const tier = { ...size, table: "proposals" as const, name: "Fictional Tier" };
const small = "10000000-0000-4000-8000-0000000000b1";
const withTier = (more: Partial<ReturnType<typeof plan>> = {}) =>
  plan({
    proposals: [proposal({ values: { [tier.id]: [small] } })],
    proposalColumns: columnsOf([tier]),
    ...more,
  });
const proposalsEditor = ["plan:view", "plan:edit", "people:view"];
const openProposals = (
  path = "/projects?tab=proposals",
  start = withTier(),
  more: object = {},
  permissions = proposalsEditor,
) => openPage(path, start, { "GET /api/lists": lists, ...more }, permissions);

describe("the columns added to Proposals", () => {
  it("shows a proposal's value in its column", async () => {
    await openProposals();
    expect(
      screen.getByRole("button", { name: /^Fictional Tier column/ }),
    ).toBeDefined();
    expect(screen.getByRole("grid").textContent).toContain("Small");
  });

  it("offers no new column to a role that only reads the plan", async () => {
    await openProposals(undefined, withTier({ canEdit: false }), {}, [
      "plan:view",
      "people:view",
    ]);
    expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
  });

  it("adds a column to Proposals for an editor of the plan", async () => {
    // Given the New column dialog on Proposals
    const path = "POST /api/proposals/columns";
    const { fetch } = await openProposals(undefined, withTier(), {
      [path]: () =>
        Response.json(
          {
            field: { ...tier, id: "new", name: "Fictional Region" },
            changeSetId,
          },
          { status: 201 },
        ),
    });
    const dialog = await newColumn();

    // When a number column is named and added
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Fictional Region",
    );
    await chooseIn(dialog, "Type", "Number");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    // Then it is sent to Proposals' columns
    await waitFor(() => {
      expect(sent(fetch, path)).toEqual([
        expect.objectContaining({ name: "Fictional Region", type: "number" }),
      ]);
    });
  });

  it("shows a proposal's added column under Columns in its details", async () => {
    await openProposals(`/projects?tab=proposals&open=${proposalId}`);
    const columns = await within(sidePanel()).findByRole("region", {
      name: "Columns",
    });
    expect(columns.textContent).toContain("Fictional Tier");
    expect(columns.textContent).toContain("Small");
  });

  it("lists a proposal's own rows under Details, before Columns", async () => {
    await openProposals(`/projects?tab=proposals&open=${proposalId}`);
    const details = await within(sidePanel()).findByRole("region", {
      name: "Details",
    });
    const terms = within(details)
      .getAllByRole("term")
      .map(({ textContent }) => textContent);
    expect(terms.at(0)).toBe("Name");
    expect(terms.slice(-3)).toEqual(["Features", "Effort", "Discussion"]);
    expect(terms).not.toContain("Fictional Tier");
  });

  it("sends a value chosen in New proposal's added column", async () => {
    // Given New proposal on Proposals, which has an added column
    const path = "POST /api/proposals";
    const after = withTier({
      proposals: [proposal(), proposal({ id: newId, name: "Added Proposal" })],
    });
    const { fetch, held } = await openProposals(undefined, withTier(), {
      [path]: addingAnswer(() => after),
    });
    await userEvent.click(await newButton("proposal"));
    const form = await screen.findByRole("region", { name: "New proposal" });

    // When it is named, given a choice in the column, and added
    await userEvent.type(
      within(form).getByRole("textbox", { name: "Name" }),
      "Added Proposal",
    );
    await userEvent.click(
      within(form).getByRole("button", { name: "Change Fictional Tier" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Small" }));
    held.plan = after;
    await userEvent.click(within(form).getByRole("button", { name: "Add" }));

    // Then the request holds the column's value
    await waitFor(() => {
      expect(sent(fetch, path)).toEqual([
        {
          records: [
            expect.objectContaining({
              name: "Added Proposal",
              values: { [tier.id]: [small] },
            }),
          ],
        },
      ]);
    });
  });

  it("opens a linked column's menu and takes the column out of the address", async () => {
    const { history } = await openProposals(
      `/projects?tab=proposals&column=${tier.id}`,
    );
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain("Fictional Tier");
    await waitFor(() => {
      expect(history.location.search).not.toContain("column=");
    });
  });

  it("lets a linked column go on a tab without added columns, so Proposals opens no menu", async () => {
    // Given a link to the column on the Projects tab
    const { history } = await openProposals(`/projects?column=${tier.id}`);
    await waitFor(() => {
      expect(history.location.search).not.toContain("column=");
    });

    // When Proposals shows
    await userEvent.click(screen.getByRole("tab", { name: "Proposals" }));
    await screen.findByRole("grid", { name: "Proposals" });

    // Then the column's menu stays closed
    expect(
      screen.getByRole("button", { name: /^Fictional Tier column/ }),
    ).toBeDefined();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens a link to one of its columns on Proposals with the column's menu", async () => {
    await openProposals("/go/column/4", withTier(), {
      "GET /api/go/column/4": () =>
        Response.json({
          result: "found",
          kind: "column",
          id: tier.id,
          table: "proposals",
        }),
    });
    expect((await screen.findByRole("menu")).textContent).toContain(
      "Fictional Tier",
    );
  });
});
