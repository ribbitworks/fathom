// SPDX-License-Identifier: Apache-2.0

// Tests for lookup columns on the People page, with the server's responses simulated: the linked
// person's words in a lookup's cells and details, and adding one through New column.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, chooseIn, detailRow } from "./test-support.tsx";
import {
  openNewColumn,
  openPeopleWith,
  peopleHolding,
} from "./test-people-columns.tsx";
import { cell, draftOf, session } from "./test-people-page.tsx";

const column = (id: string, name: string, type: string, more = {}) => ({
  id,
  keyNumber: 1,
  name,
  type,
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  ...more,
});

const mentorId = "7c0e1a52-3b4d-4e5f-8a6b-7c8d9e0f1a21";
const deskId = "7c0e1a52-3b4d-4e5f-8a6b-7c8d9e0f1a22";
const mentor = column(mentorId, "Mentor", "record", { linkedTable: "people" });
const desk = column(deskId, "Desk", "text");
const mentorName = column("f3", "Mentor's name", "lookup", {
  linkedTable: "people",
  lookupVia: mentorId,
  lookupShows: "preferredName",
});
const mentorDesk = column("f4", "Mentor's desk", "lookup", {
  linkedTable: "people",
  lookupVia: mentorId,
  lookupShows: deskId,
});
const fields = [mentor, desk, mentorName, mentorDesk];

const person = (id: string, name: string, more: object = {}) => ({
  id,
  keyNumber: 1,
  preferredName: name,
  employeeId: id,
  positionId: "position-1",
  values: {},
  links: {},
  linked: {},
  ...more,
});

const people = [
  person("p1", "Avery Fictional", { linked: { [mentorId]: ["p3"] } }),
  person("p2", "Blake Fictional"),
  person("p3", "Casey Fictional", { texts: { [deskId]: "Harbour 4" } }),
];

const open = (at = "/people", shown = fields) =>
  openPeopleWith(peopleHolding(people, shown), {}, at);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a lookup on People", () => {
  it("shows the linked person's name, and a column added to People, in its cells", async () => {
    await open();
    expect(cell("p1", "f3").textContent).toBe("Casey Fictional");
    expect(cell("p1", "f4").textContent).toBe("Harbour 4");
    expect(cell("p2", "f3").textContent).toBe("");
  });

  it("shows the linked person's words in a person's details", async () => {
    await open("/people?open=p1");
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    expect(detailRow("Mentor's desk", details).textContent).toContain(
      "Harbour 4",
    );
  });
});

describe("a lookup of a linked person's drafted value", () => {
  // Avery's own draft renames them, and their mentor Casey's draft moves Casey's desk.
  const drafted = people.map((one) =>
    one.id === "p1"
      ? {
          ...one,
          preferredName: "Avery Renamed",
          draft: draftOf({
            action: "changed",
            changed: ["preferredName"],
            live: { values: {}, preferredName: "Avery Fictional" },
          }),
        }
      : one.id === "p3"
        ? {
            ...one,
            texts: { [deskId]: "Harbour 9" },
            draft: draftOf({
              action: "changed",
              changed: [deskId],
              live: { values: {}, texts: { [deskId]: "Harbour 4" } },
            }),
          }
        : one,
  );

  it("shows the drafted words in the row, and the live ones in its Live row", async () => {
    await openPeopleWith(peopleHolding(drafted, fields), {});

    const drafts = cell("p1", "f4");
    expect(drafts.textContent).toContain("Harbour 9");
    const liveRow = drafts.closest("tr")
      ?.nextElementSibling as HTMLTableRowElement;
    expect(liveRow.className).toContain("recordLiveRow");
    expect(
      liveRow.cells.item((drafts as HTMLTableCellElement).cellIndex)
        ?.textContent,
    ).toContain("Harbour 4");
  });
});

describe("a lookup only drafted to be added", () => {
  // A drafted lookup, and a person whose draft links them to someone else.
  const drafted = { ...mentorName, draft: draftOf({ action: "created" }) };
  const relinked = people.map((one) =>
    one.id === "p1"
      ? {
          ...one,
          linked: { [mentorId]: ["p2"] },
          draft: draftOf({
            action: "changed",
            changed: [mentorId],
            live: { values: {}, linked: { [mentorId]: ["p3"] } },
          }),
        }
      : one,
  );
  const openRelinked = (at = "/people") =>
    openPeopleWith(peopleHolding(relinked, [mentor, desk, drafted]), {}, at);

  it("shows nothing in a changed person's Live row, as any drafted column", async () => {
    await openRelinked();

    const drafts = cell("p1", "f3");
    expect(drafts.textContent).toContain("Blake Fictional");
    const liveRow = drafts.closest("tr")
      ?.nextElementSibling as HTMLTableRowElement;
    expect(liveRow.className).toContain("recordLiveRow");
    const live = liveRow.cells.item((drafts as HTMLTableCellElement).cellIndex);
    expect(live?.textContent).toBe(", live");
  });

  it("shows nothing in the Live row of a person whose draft changes another column", async () => {
    const renamed = people.map((one) =>
      one.id === "p1"
        ? {
            ...one,
            preferredName: "Avery Renamed",
            draft: draftOf({
              action: "changed",
              changed: ["preferredName"],
              live: { values: {}, preferredName: "Avery Fictional" },
            }),
          }
        : one,
    );
    await openPeopleWith(peopleHolding(renamed, [mentor, desk, drafted]), {});

    const drafts = cell("p1", "f3");
    const liveRow = drafts.closest("tr")
      ?.nextElementSibling as HTMLTableRowElement;
    expect(liveRow.className).toContain("recordLiveRow");
    expect(
      liveRow.cells.item((drafts as HTMLTableCellElement).cellIndex)
        ?.textContent,
    ).toBe("");
  });

  it("shows nothing live for a drafted column whose values are a list, such as a Choice", async () => {
    const role = column("f5", "Role", "choice", {
      listId: "positions",
      multiple: true,
      draft: draftOf({ action: "created" }),
    });
    const chosen = people.map((one) =>
      one.id === "p1"
        ? {
            ...one,
            preferredName: "Avery Renamed",
            values: { f5: ["position-1"] },
            draft: draftOf({
              action: "changed",
              changed: ["preferredName"],
              live: { values: {}, preferredName: "Avery Fictional" },
            }),
          }
        : one,
    );
    await openPeopleWith(peopleHolding(chosen, [mentor, desk, role]), {});

    const drafts = cell("p1", "f5");
    const liveRow = drafts.closest("tr")
      ?.nextElementSibling as HTMLTableRowElement;
    expect(
      liveRow.cells.item((drafts as HTMLTableCellElement).cellIndex)
        ?.textContent,
    ).toBe("");
  });

  it("shows no live value in the changed person's details", async () => {
    await openRelinked("/people?open=p1");

    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    const row = detailRow("Mentor's name", details);
    expect(row.textContent).toBe(
      "Mentor's nameBlake Fictional, Draft: filled in, live, empty",
    );
  });
});

describe("New column's Lookup", () => {
  const added = () => Response.json({ field: mentorName }, { status: 201 });
  const typesOffered = async (dialog: HTMLElement) => {
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Type" }),
    );
    return (await screen.findAllByRole("option")).map(
      (option) => option.textContent,
    );
  };

  it("is offered once the table has a Record column", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, [mentor]),
    });
    expect(await typesOffered(dialog)).toContain("Lookup");
  });

  it("isn't offered on a table with no Record column", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, [desk]),
    });
    const types = await typesOffered(dialog);
    expect(types).toContain("Text");
    expect(types).not.toContain("Lookup");
  });

  it("offers the linked table's built-in columns, then its added ones but Record and lookup columns", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
    });
    await chooseIn(dialog, "Type", "Lookup");
    expect(
      within(dialog).getByRole<HTMLInputElement>("combobox", {
        name: "Record column",
      }).value,
    ).toBe("Mentor");
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Shows" }),
    );
    const options = (await screen.findAllByRole("option")).map(
      (option) => option.textContent,
    );
    expect(options[0]).toBe("Name");
    expect(options.at(-1)).toBe("Desk");
    expect(options).not.toContain("Mentor");
    expect(options).not.toContain("Mentor's name");
  });

  it("adds a lookup following the Record column and showing the column chosen", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, [mentor, desk]),
      "POST /api/people/columns": added,
    });
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Mentor's desk",
    );
    await chooseIn(dialog, "Type", "Lookup");
    await chooseIn(dialog, "Shows", "Desk");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          name: "Mentor's desk",
          type: "lookup",
          visibility: "general",
          multiple: false,
          required: false,
          lookupVia: mentorId,
          lookupShows: deskId,
        },
      ]);
    });
  });

  it("follows another Record column picked, showing its first column again", async () => {
    const buddyId = "7c0e1a52-3b4d-4e5f-8a6b-7c8d9e0f1a23";
    const buddy = column(buddyId, "Buddy", "record", { linkedTable: "people" });
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, [mentor, buddy, desk]),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Buddy's name");
    await chooseIn(dialog, "Type", "Lookup");
    await chooseIn(dialog, "Shows", "Desk");
    await chooseIn(dialog, "Record column", "Buddy");
    expect(
      within(dialog).getByRole<HTMLInputElement>("combobox", { name: "Shows" })
        .value,
    ).toBe("Name");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        { lookupVia: buddyId, lookupShows: "preferredName" },
      ]);
    });
  });

  it("names its type, but no Record column nor shown column, when editing a lookup whose Record column isn't shown, and keeps both", async () => {
    const fetch = await openPeopleWith(
      peopleHolding(people, [desk, mentorName]),
      {
        "PUT /api/people/columns/f3": () =>
          Response.json({ field: { ...mentorName, name: "Mentor" } }),
      },
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Mentor's name column" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit column…" }),
    );
    const edit = await screen.findByRole("dialog", { name: "Edit column" });
    expect(
      within(edit).getByRole<HTMLInputElement>("combobox", { name: "Type" })
        .value,
    ).toBe("Lookup");
    for (const name of ["Record column", "Shows"]) {
      expect(
        within(edit).getByRole<HTMLInputElement>("combobox", { name }).value,
      ).toBe("");
    }
    const name = within(edit).getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Mentor");
    await userEvent.click(within(edit).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", "/api/people/columns/f3")).toMatchObject([
        { name: "Mentor", lookupVia: mentorId, lookupShows: "preferredName" },
      ]);
    });
  });

  it("starts at the class of the column shown, for a role that classifies", async () => {
    const confidentialDesk = { ...desk, visibility: "confidential" };
    const { fetch, dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "personal:view",
        "confidential:view",
        "data:classify",
      ]),
      "GET /api/people": peopleHolding(people, [mentor, confidentialDesk]),
      "POST /api/people/columns": added,
    });
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Mentor's desk",
    );
    await chooseIn(dialog, "Type", "Lookup");
    await chooseIn(dialog, "Shows", "Desk");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        { visibility: "confidential", lookupShows: deskId },
      ]);
    });
  });
});
