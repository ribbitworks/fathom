// SPDX-License-Identifier: Apache-2.0

// Tests for Effort columns on People, with the server's responses simulated: amounts of work shown in
// the unit chosen, typed, refused, added up in Metrics, changed in a person's details, and the column
// added.

import { startingEffortConversions } from "@fathom/shared";
import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { freshFor } from "./api.ts";
import {
  bodyOf,
  chooseIn,
  positions,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import {
  columnEditor,
  openNewColumn,
  openPeopleWith,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import {
  type Answers,
  cell,
  choose as choosing,
  draftOf,
  refused,
  settle,
} from "./test-people-page.tsx";

const rework = {
  id: "f1",
  keyNumber: 1,
  name: "Rework",
  type: "effort",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
};
const avery = personWith("p1", "Avery Fictional", "efforts", { f1: 20 });
const blake = personWith("p2", "Blake Fictional", "efforts", {});
const casey = personWith("p3", "Casey Fictional", "efforts", { f1: 1 });
const peopleOf = () => peopleHolding([avery, blake, casey], [rework]);
const conversions = {
  "GET /api/effort-conversions": () => Response.json(startingEffortConversions),
};
const open = (answers: Answers = {}, at = "/people") =>
  openPeopleWith(peopleOf(), { ...conversions, ...answers }, at);
const effortOf = (row: string) => cell(row, "f1");
const choose = (item: string) => choosing("Rework", item);
const inUnit = (unit: string) =>
  `/people?units=${encodeURIComponent(JSON.stringify({ f1: unit }))}`;

const conversionsRead = (fetch: Awaited<ReturnType<typeof open>>) =>
  fetch.mock.calls.filter(([url]) => url.endsWith("/api/effort-conversions"))
    .length;
// Leaves the window and comes back, when what the page shows is read again.
// Returns to the window once what was read is no longer fresh.
const returnToWindow = () => {
  const now = Date.now() + freshFor;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
};

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("an Effort column", () => {
  it("shows each amount of work in hours at first, with the unit's code", async () => {
    await open();
    expect(effortOf("p1").textContent).toContain("20 h");
    expect(effortOf("p3").textContent).toContain("1 h");
    expect(effortOf("p2").textContent).toBe("");
  });

  it("tells the hours behind an amount shown, and when it was rounded up", async () => {
    await open({}, inUnit("person-days"));
    await userEvent.hover(await screen.findByText("0.5 PD"));
    expect(await screen.findByText("1 hour, rounded up")).toBeDefined();
  });

  it("saves an amount typed in hours, and empties it with Delete", async () => {
    const fetch = await open();
    act(() => {
      effortOf("p2").focus();
    });
    await userEvent.keyboard("12.5{Enter}");
    act(() => {
      effortOf("p1").focus();
    });
    await userEvent.keyboard("{Delete}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([
        { efforts: { f1: 13 } },
      ]);
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { efforts: { f1: null } },
      ]);
    });
  });

  it.each([
    ["-1", "Use 0 or more for Rework"],
    ["1000000", "Use 999,999 or less for Rework"],
    ["two", "Type a number for Rework, such as 1234.5"],
  ])(
    "refuses %s in the column's words, sending nothing",
    async (typed, words) => {
      const fetch = await open();
      act(() => {
        effortOf("p2").focus();
      });
      await userEvent.keyboard(`${typed}{Enter}`);
      expect(await screen.findByText(words)).toBeDefined();
      expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([]);
    },
  );

  it("shows every amount in the unit Show in chooses, rounded up, where an amount is then typed", async () => {
    const fetch = await open();
    await choose("Person-days (8 hours)");
    await waitFor(() => {
      expect(effortOf("p1").textContent).toContain("2.5 PD");
    });
    expect(effortOf("p3").textContent).toContain("0.5 PD");
    act(() => {
      effortOf("p2").focus();
    });
    await userEvent.keyboard("2{Enter}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([
        { efforts: { f1: 16 } },
      ]);
    });
  });

  it("offers Show in's units with the conversions behind each, Hours ticked", async () => {
    await open();
    await userEvent.click(
      screen.getByRole("button", { name: /^Rework column/u }),
    );
    const showIn = within(
      await screen.findByRole("group", { name: "Show in" }),
    );
    expect(
      showIn.getAllByRole("menuitem").map(({ textContent }) => textContent),
    ).toEqual([
      "Hours, chosen",
      "Person-days (8 hours)",
      "Person-weeks (8h / PD, 5 days / PW)",
      "Person-months (8h / PD, 20 days / PM)",
      "Person-quarters (8h / PD, 60 days / PQ)",
    ]);
  });

  it("is shown in hours alone to a role not sent the conversions", async () => {
    await open(
      { "GET /api/effort-conversions": refused(403) },
      inUnit("person-days"),
    );
    expect(effortOf("p1").textContent).toContain("20 h");
    await userEvent.click(
      screen.getByRole("button", { name: /^Rework column/u }),
    );
    const showIn = within(
      await screen.findByRole("group", { name: "Show in" }),
    );
    expect(
      showIn.getAllByRole("menuitem").map(({ textContent }) => textContent),
    ).toEqual(["Hours, chosen"]);
  });

  describe("to a role refused the conversions", () => {
    // Far below the suite's own limit, since a page reloading without end would run to it.
    const limit = 10_000;

    it(
      "keeps the table and the details of the person opened",
      async () => {
        // Given People shown in hours alone
        const fetch = await open({
          "GET /api/effort-conversions": refused(403),
        });
        const table = screen.getByRole("grid", { name: "People" });

        // When a person's details are opened
        await userEvent.click(
          screen.getByRole("button", {
            name: "Show details of Avery Fictional",
          }),
        );
        const details = await screen.findByRole("region", {
          name: "Avery Fictional",
        });
        await settle();

        // Then both stay on screen, and the conversions stop being read
        expect(table.isConnected).toBe(true);
        expect(details.isConnected).toBe(true);
        expect(within(details).getByText("20 hours")).toBeDefined();
        const read = conversionsRead(fetch);
        await settle();
        expect(conversionsRead(fetch)).toBe(read);
      },
      limit,
    );

    it(
      "keeps the table on returning to the window",
      async () => {
        await open({ "GET /api/effort-conversions": refused(403) });
        const table = screen.getByRole("grid", { name: "People" });
        returnToWindow();
        await settle();
        expect(table.isConnected).toBe(true);
      },
      limit,
    );

    it(
      "offers no menu of units beside an amount being changed",
      async () => {
        await open({ "GET /api/effort-conversions": refused(403) });
        await userEvent.click(
          screen.getByRole("button", {
            name: "Show details of Avery Fictional",
          }),
        );
        await userEvent.click(
          await screen.findByRole("button", { name: "Change Rework" }),
        );
        await screen.findByRole("textbox", { name: "Rework in hours" });
        expect(
          screen.queryByRole("combobox", { name: "Rework unit" }),
        ).toBeNull();
      },
      limit,
    );
  });

  it("is added up in Metrics in the unit shown, and never broken down by", async () => {
    await open(
      {},
      `${inUnit("person-days")}&breakdown=${encodeURIComponent(
        JSON.stringify(["positionId"]),
      )}&sum=f1`,
    );
    const metrics = await screen.findByRole("region", { name: "Metrics" });
    expect(
      within(metrics).getByRole("columnheader", { name: "Rework (PD)" }),
    ).toBeTruthy();
    const all = within(metrics).getByRole("rowheader", { name: "All" });
    expect(
      within(all.closest("tr") as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["3", "100%", "3", "1.5", "1"]);
    await userEvent.click(
      within(metrics).getByRole("combobox", { name: "Break down by" }),
    );
    expect(
      (await screen.findAllByRole("option")).map(
        ({ textContent }) => textContent,
      ),
    ).not.toContain("Rework");
  });

  it("spells an amount out in a person's details in the unit People shows, with its hours", async () => {
    await open({}, `${inUnit("person-days")}&open=p1`);
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    // Inheriting its row's weight, so an amount a draft changes is semibold
    expect(
      within(details)
        .getByText("2.5 person-days (20 hours)")
        .hasAttribute("data-inherit"),
    ).toBe(true);
  });

  it("spells the unit out on a person's Live line, as on the amount above it", async () => {
    const drafted = {
      ...avery,
      draft: draftOf({
        action: "changed",
        changed: ["f1"],
        live: { values: {}, efforts: { f1: 16 } },
      }),
    };
    await openPeopleWith(
      peopleHolding([drafted, blake, casey], [rework]),
      conversions,
      `${inUnit("person-days")}&open=p1`,
    );
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });
    expect(
      within(details).getByText("2.5 person-days (20 hours)"),
    ).not.toBeNull();
    expect(
      within(details).getByText("2 person-days (16 hours)"),
    ).not.toBeNull();
  });

  it("changes an amount in a person's details in People's unit, or another chosen beside it", async () => {
    // Given Blake's details beside People shown in person-days
    const fetch = await open({}, `${inUnit("person-days")}&open=p2`);
    await screen.findByRole("region", { name: "Blake Fictional" });
    await userEvent.click(
      screen.getByRole("button", { name: "Change Rework" }),
    );

    // When hours are chosen beside the box, and 6 typed
    await screen.findByRole("textbox", { name: "Rework in person-days" });
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Rework unit" }),
      "hours",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Rework in hours" }),
      "6{Enter}",
    );

    // Then 6 hours are saved, and the table still shows person-days
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([
        { efforts: { f1: 6 } },
      ]);
    });
    expect(effortOf("p1").textContent).toContain("2.5 PD");
  });

  it("says People couldn't load when the conversions fail to be read, reading them again on Try again", async () => {
    let failing = true;
    const fetch = serverAnswers({
      "GET /api/session": columnEditor,
      "GET /api/people": peopleOf(),
      "GET /api/views/people": () => Response.json([]),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "GET /api/effort-conversions": () =>
        failing
          ? Response.json({ error: "Down" }, { status: 500 })
          : Response.json(startingEffortConversions),
    });
    renderApp("/people");
    expect(await screen.findByText(/could not load the people/u)).toBeDefined();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(effortOf("p1").textContent).toContain("20 h");
    });
    expect(conversionsRead(fetch)).toBeGreaterThan(1);
  });

  it("keeps the table in its unit when the conversions fail to be read again", async () => {
    // Given People shown in person-days
    let failing = false;
    const fetch = await open(
      {
        "GET /api/effort-conversions": () =>
          failing ? refused(500)() : Response.json(startingEffortConversions),
      },
      inUnit("person-days"),
    );
    const table = screen.getByRole("grid", { name: "People" });

    // When returning to the window reads them again, and fails
    failing = true;
    returnToWindow();
    await waitFor(() => {
      expect(conversionsRead(fetch)).toBe(2);
    });
    await settle();

    // Then the same table still shows person-days
    expect(table.isConnected).toBe(true);
    expect(effortOf("p1").textContent).toContain("2.5 PD");
  });

  it("keeps the table on screen as it gains its first Effort column, in hours until the conversions are read", async () => {
    // Given People with no Effort column, and conversions that are never answered
    let fields: (typeof rework)[] = [];
    await openPeopleWith(() => peopleHolding([avery], fields)(), {
      "GET /api/effort-conversions": () =>
        new Promise<Response>(() => undefined),
    });
    const table = screen.getByRole("grid", { name: "People" });

    // When People is read again with one
    fields = [rework];
    returnToWindow();

    // Then the same table shows it in hours
    await waitFor(() => {
      expect(effortOf("p1").textContent).toContain("20 h");
    });
    expect(table.isConnected).toBe(true);
  });

  describe("for a new person", () => {
    const support = { ...rework, id: "f2", keyNumber: 2, name: "Support" };
    const added = {
      "POST /api/people": () =>
        Response.json({ ids: ["p9"], changeSetId: null }, { status: 201 }),
    };

    // New person beside People shown in person-days, with 2 person-weeks of Rework entered.
    const enterPersonWeeks = async (answers: Answers = {}) => {
      const fetch = await open(
        {
          "GET /api/people": peopleHolding([avery], [rework, support]),
          ...added,
          ...answers,
        },
        inUnit("person-days"),
      );
      await userEvent.click(screen.getByRole("button", { name: "New person" }));
      const form = within(
        await screen.findByRole("region", { name: "New person" }),
      );
      expect(
        form.getByRole("textbox", { name: "Rework in person-days" }),
      ).toBeDefined();
      await userEvent.selectOptions(
        form.getByRole("combobox", { name: "Rework unit" }),
        "person-weeks",
      );
      await userEvent.type(
        form.getByRole("textbox", { name: "Rework in person-weeks" }),
        "2",
      );
      await userEvent.type(
        form.getByRole("textbox", { name: "Name" }),
        "Drew Fictional",
      );
      await userEvent.type(form.getByRole("textbox", { name: "ID" }), "E9");
      await userEvent.click(
        form.getByRole("button", { name: "Change Position" }),
      );
      await userEvent.click(
        await screen.findByRole("option", { name: "Fictional Engineer" }),
      );
      return fetch;
    };
    const add = async () => {
      await userEvent.click(
        within(screen.getByRole("region", { name: "New person" })).getByRole(
          "button",
          { name: "Add" },
        ),
      );
    };
    const expectHours = async (
      fetch: Awaited<ReturnType<typeof open>>,
      hours: number,
    ) => {
      await waitFor(() => {
        expect(bodyOf(fetch, "POST", "/api/people")).toMatchObject([
          { people: [{ efforts: { f1: hours } }] },
        ]);
      });
    };

    it("is entered in People's unit, or another chosen beside it", async () => {
      const fetch = await enterPersonWeeks();
      await add();
      await expectHours(fetch, 80);
    });

    it("keeps the unit it was typed in when another column's unit changes", async () => {
      const fetch = await enterPersonWeeks();
      await choosing("Support", "Person-days (8 hours)");
      await add();
      await expectHours(fetch, 80);
    });

    it("keeps the unit it was typed in when People is drawn again", async () => {
      // Given 2 person-weeks entered
      let failing = false;
      const fetch = await enterPersonWeeks({
        "GET /api/people": () =>
          failing
            ? refused(500)()
            : peopleHolding([avery], [rework, support])(),
      });

      // When People fails to be read again, then is read on Try again
      failing = true;
      returnToWindow();
      const again = await screen.findByRole("button", { name: "Try again" });
      failing = false;
      await userEvent.click(again);
      await screen.findByRole("region", { name: "New person" });

      // Then adding the person saves 80 hours
      await add();
      await expectHours(fetch, 80);
    });
  });

  it("isn't read where People has no Effort column", async () => {
    const fetch = await openPeopleWith(peopleHolding([avery], []), {
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
    });
    expect(conversionsRead(fetch)).toBe(0);
  });
});

describe("the New column dialog", () => {
  it("offers Effort straight after Duration, and adds an Effort column", async () => {
    const { fetch, dialog } = await openNewColumn({
      "GET /api/people": peopleOf(),
      ...conversions,
      "POST /api/people/columns": () =>
        Response.json(
          { field: { ...rework, id: "f3", name: "Support" } },
          { status: 201 },
        ),
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Support");
    await userEvent.click(within(dialog).getByLabelText("Type"));
    const types = (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );
    expect(types.indexOf("Effort")).toBe(types.indexOf("Duration") + 1);
    await userEvent.keyboard("{Escape}");
    await chooseIn(dialog, "Type", "Effort");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          dated: true,
          name: "Support",
          type: "effort",
          visibility: "general",
          multiple: false,
          required: false,
        },
      ]);
    });
  });
});
