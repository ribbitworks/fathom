// SPDX-License-Identifier: Apache-2.0

// Tests for Link to another table columns on the People page, with the server's responses
// simulated: a linked person named in their cell and details, where the name opens them, a person
// picked, and adding the column through New column.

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
import { cell } from "./test-people-page.tsx";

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
    await chooseIn(dialog, "Type", "Link to another table");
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

describe("the Edit column dialog", () => {
  it("keeps a link column's table, sending it unchanged", async () => {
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
