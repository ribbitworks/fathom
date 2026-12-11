// SPDX-License-Identifier: Apache-2.0

// Tests for People columns that change over time, with the server's responses simulated: the New
// column dialog's Changes over time box, fixed once the column is made, and a coming value shown in a
// person's details.

import { screen, waitFor, within } from "@testing-library/react";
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

const desk = {
  id: "f1",
  keyNumber: 1,
  name: "Desk",
  type: "text",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
};
const dated = { ...desk, dated: true };
const avery = personWith("p1", "Avery Fictional", "texts", {
  f1: "North 4-12",
});

const added = () =>
  Response.json(
    { field: { ...desk, id: "f2", name: "Entrance" } },
    { status: 201 },
  );

const box = (dialog: HTMLElement) =>
  within(dialog).queryByRole<HTMLInputElement>("checkbox", {
    name: "Changes over time",
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("New column's Changes over time", () => {
  it("is ticked to start with on People, and sent with the column", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding([avery], [desk]),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Entrance");
    await chooseIn(dialog, "Type", "Text");

    expect(box(dialog)?.checked).toBe(true);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          name: "Entrance",
          type: "text",
          visibility: "general",
          multiple: false,
          required: false,
          dated: true,
        },
      ]);
    });
  });

  it("sends an unticked column as one that doesn't change over time", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleHolding([avery], [desk]),
      "POST /api/people/columns": added,
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Entrance");
    await chooseIn(dialog, "Type", "Text");
    await userEvent.click(box(dialog) as HTMLInputElement);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        expect.objectContaining({ name: "Entrance", dated: false }),
      ]);
    });
  });

  it.each(["Note", "Files", "Calculated date", "Calculated duration"])(
    "isn't offered for %s",
    async (type) => {
      const { dialog } = await openNewColumn({
        "GET /api/people": peopleHolding([avery], [desk]),
      });
      await chooseIn(dialog, "Type", type);

      expect(box(dialog)).toBeNull();
    },
  );

  it("shows the setting greyed when the column is edited, saying it can't change", async () => {
    await openPeopleWith(peopleHolding([avery], [dated]));
    await userEvent.click(
      await screen.findByRole("button", { name: "Desk column" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit column…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Edit column" });

    const shown = box(dialog) as HTMLInputElement;
    expect(shown.checked).toBe(true);
    expect(shown.disabled).toBe(true);
    expect(
      within(dialog).getByText(
        "A column cannot start or stop changing over time",
      ),
    ).toBeDefined();
  });
});

describe("a column that changes over time, with a value coming", () => {
  const coming = {
    ...avery,
    comingValues: { links: {}, texts: { f1: "North 2" } },
    comingValuesFrom: { f1: "2027-03-01" },
  };

  it("shows only today's value in its cell", async () => {
    await openPeopleWith(peopleHolding([coming], [dated]));

    expect(cell("p1", "f1").textContent).toBe("North 4-12");
  });

  it("shows the coming value and its day under today's in the person's details", async () => {
    await openPeopleWith(
      peopleHolding([coming], [dated]),
      {},
      "/people?open=p1",
    );
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });

    expect(detailRow("Desk", details).textContent).toBe(
      "DeskNorth 4-12North 2 from Mar 1, 2027",
    );
  });

  it("says a column emptied from a later day is empty from then", async () => {
    await openPeopleWith(
      peopleHolding([{ ...coming, comingValues: { links: {} } }], [dated]),
      {},
      "/people?open=p1",
    );
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });

    expect(detailRow("Desk", details).textContent).toBe(
      "DeskNorth 4-12None from Mar 1, 2027",
    );
  });

  it("words its changes on the person's timeline with the values", async () => {
    await openPeopleWith(
      peopleHolding([coming], [dated]),
      {
        // Start and end dates, which a timeline holds, are personal.
        "GET /api/session": session(["people:view", "personal:view"]),
        "GET /api/people/p1/timeline": () =>
          Response.json({
            days: [
              {
                day: "2027-03-01",
                changes: [
                  {
                    field: "column",
                    column: { id: "f1", name: "Desk" },
                    columnValue: { links: {}, texts: { f1: "North 2" } },
                    columnWas: { links: {}, texts: { f1: "North 4-12" } },
                  },
                ],
              },
            ],
          }),
      },
      "/people?open=p1",
    );

    await waitFor(() => {
      expect(
        document.getElementById("person-timeline")?.closest("section")
          ?.textContent,
      ).toContain("Desk North 2 changed from North 4-12");
    });
  });

  it("is changed from the day shown, sending that day with the value", async () => {
    const day = "2025-01-01";
    const fetch = await openPeopleWith(
      peopleHolding([avery], [dated]),
      {
        // Past values are Personal.
        "GET /api/session": session([
          "people:view",
          "people:edit",
          "personal:view",
          "personal:edit",
        ]),
        [`GET /api/people?on=${day}`]: peopleHolding([avery], [dated]),
      },
      `/people?open=p1&day=${day}`,
    );
    await screen.findByRole("region", { name: "Avery Fictional" });
    await userEvent.click(screen.getByRole("button", { name: "Change Desk" }));
    const box = await screen.findByRole("textbox", { name: "Desk" });
    await userEvent.clear(box);
    await userEvent.type(box, "West 1-01{Enter}");

    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { texts: { f1: "West 1-01" }, valuesFrom: { f1: day } },
      ]);
    });
  });
});
