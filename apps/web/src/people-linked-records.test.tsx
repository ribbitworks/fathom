// SPDX-License-Identifier: Apache-2.0

// Tests for Record columns on the People page, with the server's responses simulated: a linked
// person or feature named in its cell and details, where the name opens it, a person picked, and
// adding the column through New column, which offers the tables the role sees.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, chooseIn, detailRow } from "./test-support.tsx";
import {
  openNewColumn,
  openPeopleWith,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { cell, session } from "./test-people-page.tsx";
import {
  answers as planAnswers,
  featurePlan,
  first,
  project,
} from "./test-projects-page.tsx";
import {
  fictionalRelease,
  fictionalStream,
  streamsAnswer,
} from "./test-releases.ts";

const mentor = {
  id: "f1",
  keyNumber: 1,
  name: "Mentor",
  type: "record",
  listId: null,
  visibility: "general",
  linkedTable: "people",
  multiple: false,
  required: false,
};
const avery = personWith("p1", "Avery Fictional", "linked", { f1: ["p3"] });
const blake = personWith("p2", "Blake Fictional", "linked", {});
const casey = personWith("p3", "Casey Fictional", "linked", {});
const peopleOf = () => peopleHolding([blake, avery, casey], [mentor]);
const open = (at = "/people") => openPeopleWith(peopleOf(), {}, at);
const mentorOf = (row: string) => cell(row, "f1");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a link column on People", () => {
  it("reads no plan while no column links to Features", async () => {
    const fetch = await open();
    expect(
      fetch.mock.calls.some(([url]) => url.startsWith("/api/projects")),
    ).toBe(false);
  });

  it("names the linked person in their cell", async () => {
    await open();
    expect(mentorOf("p1").textContent).toBe("Casey Fictional");
    expect(mentorOf("p2").textContent).toBe("");
  });

  it("links a person picked in a cell, by name", async () => {
    const fetch = await open();
    act(() => {
      mentorOf("p2").focus();
    });
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("Avery{Enter}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([
        { linked: { f1: ["p1"] } },
      ]);
    });
  });

  it("names the linked person in a person's details, opening theirs", async () => {
    await open("/people?open=p1");
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    await userEvent.click(
      within(detailRow("Mentor", details)).getByRole("button", {
        name: "Casey Fictional",
      }),
    );
    expect(
      await screen.findByRole("region", { name: "Casey Fictional" }),
    ).toBeDefined();
  });

  it("names several linked people in a person's details, A to Z", async () => {
    const buddies = { ...mentor, id: "f2", name: "Buddies", multiple: true };
    await openPeopleWith(
      peopleHolding(
        [
          personWith("p1", "Avery Fictional", "linked", { f2: ["p3", "p2"] }),
          blake,
          casey,
        ],
        [buddies],
      ),
      {},
      "/people?open=p1",
    );
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    expect(
      within(detailRow("Buddies", details))
        .getAllByRole("button", { name: /Fictional$/u })
        .map(({ textContent }) => textContent),
    ).toEqual(["Blake Fictional", "Casey Fictional"]);
  });
});

describe("a link column on People linking to Features", () => {
  const mainFeature = {
    ...mentor,
    id: "f4",
    name: "Main Feature",
    linkedTable: "features",
  };
  const openLinking = (at = "/people") =>
    openPeopleWith(
      peopleHolding(
        [
          personWith("p1", "Avery Fictional", "linked", { f4: [first.id] }),
          blake,
        ],
        [mainFeature],
      ),
      {
        ...planAnswers,
        "GET /api/projects": () => Response.json(featurePlan()),
      },
      at,
    );

  it("names the linked feature in its cell", async () => {
    await openLinking();
    await waitFor(() => {
      expect(cell("p1", "f4").textContent).toBe(first.name);
    });
  });

  it("names the linked feature in a person's details, opening it on Features", async () => {
    await openLinking("/people?open=p1");
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    await userEvent.click(
      await within(detailRow("Main Feature", details)).findByRole("button", {
        name: first.name,
      }),
    );
    expect(
      await screen.findByRole("region", { name: first.name }),
    ).toBeDefined();
    expect(screen.getByRole("heading", { name: "Features" })).toBeDefined();
  });

  it("reads None in the details of a person linking no feature", async () => {
    await openLinking("/people?open=p2");
    const details = await screen.findByRole("region", {
      name: "Blake Fictional",
    });
    expect(detailRow("Main Feature", details).textContent).toContain("None");
  });
});

describe("a link column on People linking to other tables", () => {
  const linking = (id: string, name: string, linkedTable: string) => ({
    ...mentor,
    id,
    name,
    linkedTable,
  });

  it("names a linked project in its cell, its Project ID first", async () => {
    // Given a column linking to Projects, and a person linking to one
    await openPeopleWith(
      peopleHolding(
        [personWith("p1", "Avery Fictional", "linked", { f6: [project().id] })],
        [linking("f6", "Main Project", "projects")],
      ),
      {
        ...planAnswers,
        "GET /api/projects": () =>
          Response.json(featurePlan({ projects: [project()] })),
      },
    );
    // Then the cell names the project
    await waitFor(() => {
      expect(cell("p1", "f6").textContent).toBe("FP-1 Fictional Project");
    });
  });

  it("names a linked release with its schedule in a person's details, opening it on Releases", async () => {
    // Given a column linking to Releases, and a person linking to one
    await openPeopleWith(
      peopleHolding(
        [personWith("p1", "Avery Fictional", "linked", { f5: ["r1"] })],
        [linking("f5", "Release", "releases")],
      ),
      {
        "GET /api/release-streams": streamsAnswer([
          fictionalStream({
            releases: [fictionalRelease({ id: "r1", name: "Harbour" })],
          }),
        ]),
      },
      "/people?open=p1",
    );
    // When the person's details open
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    // Then the release is a link naming its schedule, which opens Releases
    await userEvent.click(
      await within(detailRow("Release", details)).findByRole("button", {
        name: "Fictional Majors: Harbour",
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Releases" }),
    ).toBeDefined();
  });

  it("names a linked feature team in its cell", async () => {
    await openPeopleWith(
      peopleHolding(
        [personWith("p1", "Avery Fictional", "linked", { f7: ["t1"] })],
        [linking("f7", "Helps", "feature_teams")],
      ),
      {
        "GET /api/feature-teams": () =>
          Response.json({
            teams: [
              {
                id: "t1",
                keyNumber: 1,
                name: "Fictional Search",
                leadId: null,
                colour: null,
                members: [],
                names: {},
              },
            ],
          }),
      },
    );
    await waitFor(() => {
      expect(cell("p1", "f7").textContent).toBe("Fictional Search");
    });
  });

  it("names a filled planned hire as the person who filled it, opening their details", async () => {
    // Given a column linking to Planned hires, and a person linking to a hire Casey filled
    const buddyFor = linking("f8", "Buddy for", "planned_hires");
    await openPeopleWith(
      () =>
        Response.json({
          people: [
            personWith("p1", "Avery Fictional", "linked", { f8: ["h9"] }),
            blake,
            casey,
          ],
          fields: [buddyFor],
          order: ["preferredName", "employeeId", "f8"],
          hiresFilled: { h9: "p3" },
        }),
      {},
      "/people?open=p1",
    );
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    // When the linked name is followed
    await userEvent.click(
      await within(detailRow("Buddy for", details)).findByRole("button", {
        name: "Casey Fictional",
      }),
    );
    // Then Casey's details open
    expect(
      await screen.findByRole("region", { name: "Casey Fictional" }),
    ).toBeDefined();
  });
});

describe("a link column's filter", () => {
  it("narrows its many records by typing, named for the column alone", async () => {
    const many = Array.from({ length: 9 }, (_, index) =>
      personWith(
        `p${String(index + 4)}`,
        `Fictional ${String(index)}`,
        "linked",
        {},
      ),
    );
    await openPeopleWith(
      peopleHolding([avery, blake, casey, ...many], [mentor]),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /^Mentor column/u }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Filter…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Filter Mentor" });
    expect(
      within(dialog).getByRole("textbox", { name: "Narrow Mentor" }),
    ).toBeDefined();
  });
});

describe("the New column dialog", () => {
  it("adds a column linking to People, taking several records", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleOf(),
      "POST /api/people/columns": () =>
        Response.json(
          { field: { ...mentor, id: "f3", name: "Buddies", multiple: true } },
          { status: 201 },
        ),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Buddies");
    await chooseIn(dialog, "Type", "Record");
    expect(within(dialog).getByLabelText("Table")).toHaveProperty(
      "value",
      "People",
    );
    await userEvent.click(within(dialog).getByLabelText("Several records"));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          dated: true,
          name: "Buddies",
          type: "record",
          visibility: "general",
          linkedTable: "people",
          multiple: true,
          required: false,
        },
      ]);
    });
  });
});

describe("the New column dialog's tables", () => {
  const tablesOffered = async (dialog: HTMLElement) => {
    await chooseIn(dialog, "Type", "Record");
    await userEvent.click(within(dialog).getByLabelText("Table"));
    return (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );
  };

  it("offers each table the role sees, adding a column linking to Features", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleOf(),
      "POST /api/people/columns": () =>
        Response.json(
          { field: { ...mentor, id: "f3", linkedTable: "features" } },
          { status: 201 },
        ),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Main Feature");
    expect(await tablesOffered(dialog)).toEqual([
      "People",
      "Features",
      "Projects",
      "Proposals",
      "Customers",
      "Milestones",
      "Activities",
      "Releases",
      "Schedules",
    ]);
    await userEvent.click(screen.getByRole("option", { name: "Features" }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        { name: "Main Feature", type: "record", linkedTable: "features" },
      ]);
    });
  });

  it("offers neither the plan's tables nor Releases to a role that doesn't see them", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
      ]),
      "GET /api/people": peopleOf(),
    });
    expect(await tablesOffered(dialog)).toEqual(["People", "Schedules"]);
  });

  it("offers Feature teams and Planned hires to a role that sees them", async () => {
    // Given a role that sees feature teams and the hiring plan, and nothing of the plan
    const { dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "feature-teams:view",
        "hiring-plan:view",
        "confidential:view",
      ]),
      "GET /api/people": peopleOf(),
    });
    // When the Table list opens, then both come last
    expect(await tablesOffered(dialog)).toEqual([
      "People",
      "Schedules",
      "Feature teams",
      "Planned hires",
    ]);
  });
});

describe("the Edit column dialog", () => {
  it("keeps a Record column's table, sending it unchanged", async () => {
    const fetch = await openPeopleWith(peopleOf(), {
      "PUT /api/people/columns/f1": () =>
        Response.json({ field: { ...mentor, name: "Mentors" } }),
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Mentor column/u }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit column…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Edit column" });
    expect(within(dialog).getByLabelText("Table")).toHaveProperty(
      "disabled",
      true,
    );
    const name = within(dialog).getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Mentors");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", "/api/people/columns/f1")).toEqual([
        {
          name: "Mentors",
          type: "record",
          visibility: "general",
          linkedTable: "people",
          multiple: false,
          required: false,
        },
      ]);
    });
  });
});
