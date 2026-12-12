// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns on People, with the server's responses simulated: their cells,
// from Date and Duration columns and a person's own Start, and the New column dialog.

import {
  fireEvent,
  act,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Field } from "@fathom/shared";
import { addedColumn } from "./added-columns.ts";
import type { CellRecord } from "./record-table.ts";
import { bodyOf, chooseIn } from "./test-support.tsx";
import {
  openNewColumn,
  openPeopleWith,
  peopleHolding,
} from "./test-people-columns.tsx";
import { cell, choose, session } from "./test-people-page.tsx";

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

const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const delivery = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61";
const after = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";
// A column the reader isn't sent, whose values they may still hold, such as one removed since.
const unseen = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f63";
const fields = [
  column(award, "Contract award", "date"),
  column(delivery, "Delivery", "date"),
  column(after, "Kick-off after", "duration", { unit: "wk" }),
  column("f4", "Kick-off", "calculated_date", {
    calculation: { start: { column: award }, add: { column: after } },
  }),
  column("f5", "Award to delivery", "calculated_duration", {
    calculation: { start: { column: award }, end: { column: delivery } },
  }),
  column("f6", "Award to year end", "calculated_duration", {
    calculation: { start: { column: award }, end: { day: "2027-01-01" } },
  }),
  column("f7", "Today to award", "calculated_duration", {
    calculation: { start: { today: true }, end: { column: award } },
  }),
  column("f8", "From unseen", "calculated_date", {
    calculation: {
      start: { column: unseen },
      add: { length: { amount: 1, unit: "wk" } },
    },
  }),
  column("f9", "Unseen to today", "calculated_duration", {
    calculation: { start: { column: unseen }, end: { today: true } },
  }),
  column("f10", "Probation end", "calculated_date", {
    visibility: "personal",
    calculation: {
      start: { column: "startDate" },
      add: { length: { amount: 3, unit: "mo" } },
    },
  }),
];

const person = (id: string, name: string, more: object) => ({
  id,
  keyNumber: 1,
  preferredName: name,
  employeeId: id,
  positionId: "position-1",
  values: {},
  links: {},
  ...more,
});

const people = [
  person("p1", "Avery Fictional", {
    startDate: "2027-01-11",
    days: { [award]: "2027-01-11", [delivery]: "2027-01-15" },
    durations: { [after]: { amount: 1, unit: "wk" } },
  }),
  person("p2", "Blake Fictional", {
    durations: { [after]: { amount: -2, unit: "wk" } },
  }),
  person("p3", "Casey Fictional", {
    days: {
      [award]: "2027-03-01",
      [delivery]: "2027-01-11",
      [unseen]: "2099-01-01",
    },
  }),
  person("p4", "Devon Fictional", {
    durations: { [after]: { amount: 1, unit: "wk" } },
  }),
];

const open = () => openPeopleWith(peopleHolding(people, fields));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-04-05T19:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a Calculated date", () => {
  it("is the start plus the row's length, or the offset after the start's name, in grey italics, until the start has a day", async () => {
    await open();
    expect(cell("p1", "f4").textContent).toBe("Jan 17, 2027");
    expect(cell("p2", "f4").textContent).toBe("Contract award − 2 wk");
    expect(
      within(cell("p2", "f4")).getByText("Contract award − 2 wk").className,
    ).toContain("Text");
    expect(cell("p3", "f4").textContent).toBe("");
    expect(cell("p4", "f4").textContent).toBe("Contract award + 1 wk");
  });

  it("shows nothing for an offset from a column the reader isn't sent", async () => {
    await open();
    expect(cell("p1", "f8").textContent).toBe("");
  });

  it("is worked out as it is live from the live record, when a draft changes one of its columns", async () => {
    // Given a person whose draft moves their award, but not their length
    await openPeopleWith(
      peopleHolding(
        [
          {
            ...people[0],
            draft: {
              action: "changed",
              changed: [award],
              live: { values: {}, links: {}, days: { [award]: "2027-01-04" } },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-11-06T09:00:00.000Z",
            },
          },
        ],
        fields,
      ),
    );
    // Then the cell reads its drafted day, and its live day from the live award plus the length
    expect(cell("p1", "f4").textContent).toContain("Jan 17, 2027");
    expect(cell("p1", "f4").textContent).toContain("live Jan 10, 2027");
  });

  it("is worked out from the draft alone while the column is only drafted to be added", async () => {
    // Given the Calculated date only drafted, and a person whose draft moves their award
    const drafted = fields.map((one) =>
      one.id === "f4"
        ? {
            ...one,
            draft: {
              action: "created",
              changed: [],
              live: {},
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-11-06T09:00:00.000Z",
            },
          }
        : one,
    );
    await openPeopleWith(
      peopleHolding(
        [
          {
            ...people[0],
            draft: {
              action: "changed",
              changed: [award],
              live: { values: {}, links: {}, days: { [award]: "2027-01-04" } },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-11-06T09:00:00.000Z",
            },
          },
        ],
        drafted,
      ),
    );

    // Then the cell reads its drafted day, and the Live row's cell nothing
    const drafts = cell("p1", "f4") as HTMLTableCellElement;
    expect(drafts.textContent).toContain("Jan 17, 2027");
    expect(drafts.textContent).not.toContain("Jan 10, 2027");
    const liveRow = drafts.closest("tr")
      ?.nextElementSibling as HTMLTableRowElement;
    expect(liveRow.className).toContain("recordLiveRow");
    expect(liveRow.cells.item(drafts.cellIndex)?.textContent).toBe(", live");
  });

  it("is worked out as it is live from a person's live Start, when a draft moves it", async () => {
    // Given a person whose draft moves their Start from Jan 4 to Jan 11
    await openPeopleWith(
      peopleHolding(
        [
          {
            ...people[0],
            draft: {
              action: "changed",
              changed: ["startDate"],
              live: { values: {}, links: {}, startDate: "2027-01-04" },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-11-06T09:00:00.000Z",
            },
          },
        ],
        fields,
      ),
    );
    // Then the cell reads its drafted day, and its live day from the live Start
    expect(cell("p1", "f10").textContent).toContain("Apr 10, 2027");
    expect(cell("p1", "f10").textContent).toContain("live Apr 3, 2027");
  });

  it("is worked out as it is live from the draft alone, without the record, and from a draft holding no days", () => {
    const kickOff = addedColumn<CellRecord, never>(
      fields[3] as Field,
      [],
      fields as Field[],
    );
    const draft = (live: object, changed: string[]) =>
      ({ action: "changed", changed, live, state: "waiting" }) as never;
    expect(
      kickOff.live(
        draft(
          {
            days: { [award]: "2027-01-04" },
            durations: { [after]: { amount: 1, unit: "wk" } },
          },
          [award],
        ),
      ),
    ).toBe("2027-01-10");
    expect(
      kickOff.live(
        draft({ durations: { [after]: { amount: 2, unit: "wk" } } }, [after]),
        people[0] as never,
      ),
    ).toBe("2027-01-24");
  });

  it("works out from a person's own Start, naming it until it has a day", async () => {
    await open();
    // The start counts as day 1.
    expect(cell("p1", "f10").textContent).toBe("Apr 10, 2027");
    expect(cell("p2", "f10").textContent).toBe("Start + 3 mo");
  });

  it("can't be typed in", async () => {
    const fetch = await open();
    act(() => {
      cell("p1", "f4").focus();
    });
    await userEvent.keyboard("2027-02-01{Enter}");
    expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([]);
  });
});

describe("a Calculated duration", () => {
  it("counts both its days, in calendar days to start, and warns where its end is before its start", async () => {
    await open();
    expect(cell("p1", "f5").textContent).toBe("5 d");
    expect(cell("p3", "f5").textContent).toContain(
      "Delivery is before Contract award",
    );
    expect(cell("p1", "f6").textContent).toContain(
      "Jan 1, 2027 is before Contract award",
    );
    expect(cell("p3", "f7").textContent).toContain(
      "Contract award is before Today",
    );
    expect(cell("p3", "f9").textContent).toContain("Today is before");
  });

  it("counts working days on the calendar, and shows weeks by their size", async () => {
    await open();
    await choose("Award to delivery", "Working days (wd)");
    await waitFor(() => {
      expect(cell("p1", "f5").textContent).toBe("5 wd");
    });
    await choose("Award to delivery", "Weeks (wk)");
    await waitFor(() => {
      expect(cell("p1", "f5").textContent).toBe("0.7 wk");
    });
  });
});

describe("the New column dialog", () => {
  const added = () => Response.json({ field: fields[3] }, { status: 201 });

  it("offers People's Start and End, the table's Date columns, then A fixed date and Today, last", async () => {
    // Given a role that sees the Personal class People's Start and End are in
    const { dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "personal:view",
      ]),
      "GET /api/people": peopleHolding(people, fields),
    });
    await chooseIn(dialog, "Type", "Calculated duration");
    await userEvent.click(within(dialog).getByLabelText("Start"));
    const options = (await screen.findAllByRole("option")).map(
      (option) => option.textContent,
    );
    expect(options).toEqual([
      "Start",
      "End",
      "Contract award",
      "Delivery",
      "A fixed date",
      "Today",
    ]);
  });

  it("offers in End all but the column chosen in Start, and A fixed date and Today in both", async () => {
    // Given a Calculated duration starting on Contract award
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
    });
    await chooseIn(dialog, "Type", "Calculated duration");
    await chooseIn(dialog, "Start", "Contract award");

    // When End is opened
    await userEvent.click(within(dialog).getByLabelText("End"));
    const options = (await screen.findAllByRole("option")).map(
      (option) => option.textContent,
    );

    // Then Contract award isn't offered
    expect(options).toEqual(["Delivery", "A fixed date", "Today"]);
  });

  it("adds a Calculated date from a Date column plus a fixed duration", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Handover");
    await chooseIn(dialog, "Type", "Calculated date");
    await chooseIn(dialog, "Start", "Contract award");
    await chooseIn(dialog, "Add", "A fixed duration");
    await userEvent.type(within(dialog).getByLabelText("Duration"), "10 wd");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          name: "Handover",
          type: "calculated_date",
          visibility: "general",
          multiple: false,
          required: false,
          calculation: {
            start: { column: award },
            add: { length: { amount: 10, unit: "wd" } },
          },
        },
      ]);
    });
  });

  it("adds a fixed duration as a number in the unit chosen beside it", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Handover");
    await chooseIn(dialog, "Type", "Calculated date");
    await chooseIn(dialog, "Start", "Contract award");
    await chooseIn(dialog, "Add", "A fixed duration");
    const unit = within(dialog).getByRole("combobox", {
      name: "Duration unit",
    });
    await userEvent.selectOptions(unit, "Months");
    // Enter there is kept from adding the column
    expect(fireEvent.keyDown(unit, { key: "Enter" })).toBe(false);
    await userEvent.type(within(dialog).getByLabelText("Duration"), "3");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        {
          calculation: {
            start: { column: award },
            add: { length: { amount: 3, unit: "mo" } },
          },
        },
      ]);
    });
  });

  it("refuses a fixed date plus a fixed duration at its foot, sending nothing", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Launch");
    await chooseIn(dialog, "Type", "Calculated date");
    await chooseIn(dialog, "Start", "A fixed date");
    await userEvent.type(
      within(dialog).getByLabelText("Start date"),
      "20270531",
    );
    await chooseIn(dialog, "Add", "A fixed duration");
    await userEvent.type(within(dialog).getByLabelText("Duration"), "10 wd");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveProperty(
      "textContent",
      "Start or Add needs to be a column",
    );
    expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([]);
  });

  it("starts at the strictest class of the columns it works out from, for a role that classifies", async () => {
    const confidential = fields.map((field) =>
      field.id === award ? { ...field, visibility: "confidential" } : field,
    );
    const { fetch, dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "plan:view",
        "personal:view",
        "confidential:view",
        "data:classify",
      ]),
      "GET /api/people": peopleHolding(people, confidential),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Handover");
    await chooseIn(dialog, "Type", "Calculated duration");
    await chooseIn(dialog, "Start", "Contract award");
    await chooseIn(dialog, "End", "A fixed date");
    await userEvent.type(within(dialog).getByLabelText("End date"), "20271231");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        {
          visibility: "confidential",
          calculation: { end: { day: "2027-12-31" } },
        },
      ]);
    });
  });

  it("keeps the Start, but not the Add, when the type changes", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Launch");
    await chooseIn(dialog, "Type", "Calculated date");
    await chooseIn(dialog, "Start", "Contract award");
    await chooseIn(dialog, "Add", "Kick-off after");
    await chooseIn(dialog, "Type", "Calculated duration");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    expect(await within(dialog).findByText("End needed")).toBeDefined();
    expect(within(dialog).queryByText("Start needed")).toBeNull();
  });

  it("offers only A fixed duration in Add with no Duration column", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(
        people,
        fields.filter(({ type }) => type !== "duration"),
      ),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Launch");
    await chooseIn(dialog, "Type", "Calculated date");
    await userEvent.click(within(dialog).getByLabelText("Add"));
    expect(
      (await screen.findAllByRole("option")).map(
        (option) => option.textContent,
      ),
    ).toEqual(["A fixed duration"]);
  });

  it("names each field still needed", async () => {
    const { dialog } = await openNewColumn({
      "GET /api/people": peopleHolding(people, fields),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Launch");
    await chooseIn(dialog, "Type", "Calculated duration");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    expect(await within(dialog).findByText("Start needed")).toBeDefined();
    expect(within(dialog).getByText("End needed")).toBeDefined();
  });

  it("starts at the class of People's own Start, worked out from it", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/session": session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "plan:view",
        "personal:view",
        "data:classify",
      ]),
      "GET /api/people": peopleHolding(people, fields),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Probation");
    await chooseIn(dialog, "Type", "Calculated date");
    await chooseIn(dialog, "Start", "Start");
    await chooseIn(dialog, "Add", "A fixed duration");
    await userEvent.type(within(dialog).getByLabelText("Duration"), "3 mo");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toMatchObject([
        {
          visibility: "personal",
          calculation: { start: { column: "startDate" } },
        },
      ]);
    });
  });
});
