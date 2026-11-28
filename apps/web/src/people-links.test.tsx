// SPDX-License-Identifier: Apache-2.0

// Tests for Link to another table columns on the People page, with the server's responses
// simulated: a linked person named in their cell and a person's details, where the name opens them,
// a person picked in the cell, exported by name, and adding the column through New column.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { Field, Person } from "@fathom/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addedColumn } from "./added-columns.ts";
import { exportValue } from "./exports.ts";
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

  it("is exported by name", async () => {
    await open();
    const column = addedColumn<Person, never>(mentor as Field, [], {
      people: [
        { id: "p3", label: "Casey Fictional", retired: false, description: "" },
      ],
    });
    expect(exportValue(column, avery as Person)).toBe("Casey Fictional");
    expect(exportValue(column, blake as Person)).toBe("");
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
