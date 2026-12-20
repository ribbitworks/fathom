// SPDX-License-Identifier: Apache-2.0

// Tests for New page: what is wrong with the columns typed in, the request they make, and the
// dialog's two steps, refusals and the page it makes, with the server's responses simulated.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { plainTextNeeded, privatePageCaps, tooManyPages } from "@fathom/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnProblems, columnRequests } from "./new-page-dialog.tsx";
import {
  followUps,
  maker,
  nameField,
  pageAnswers,
} from "./test-private-pages.ts";
import {
  bodyOf,
  positions,
  renderApp,
  teamsList,
  serverAnswers,
} from "./test-support.tsx";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const typed = (
  name: string,
  type: "text" | "choice" | "date" = "text",
  listId: string | null = null,
) => ({ key: name, name, type, listId });

describe("the columns typed in", () => {
  it("need a name each, their own, and a list for a choice", () => {
    expect(
      columnProblems([
        typed(""),
        typed("Due", "date"),
        typed("due"),
        typed("Stage", "choice"),
      ]),
    ).toEqual([
      { name: "Name needed" },
      {},
      { name: "Another column has that name." },
      { list: "List needed" },
    ]);
  });

  it("need plain names, with nothing that turns the words after them round", () => {
    expect(columnProblems([typed("Due\u202Eetad"), typed("Stage\t")])).toEqual([
      { name: plainTextNeeded },
      {},
    ]);
  });

  it("can't be called Key, after the column of row keys", () => {
    expect(columnProblems([typed("Title"), typed(" key")])).toEqual([
      {},
      { name: "Another column has that name." },
    ]);
  });

  it("ask for the first column and each named one after it, a choice with its list and the rest General", () => {
    expect(
      columnRequests([
        typed("Name"),
        typed("Stage", "choice", "l1"),
        typed("Phase", "choice"),
        typed(""),
      ]),
    ).toEqual([
      { name: "Name", type: "text", visibility: "general" },
      { name: "Stage", type: "choice", listId: "l1" },
      { name: "Phase", type: "choice" },
    ]);
  });
});

const linkingMaker = {
  ...maker,
  permissions: [...maker.permissions, "people:view", "features:view"],
};

const openNewPage = async () => {
  await userEvent.click(
    await screen.findByRole("button", { name: "New page" }),
  );
  return screen.findByRole("dialog", { name: "New page" });
};

describe("New page", () => {
  it("needs a name of its own before its columns", async () => {
    // Given the maker of Follow-ups, with New page open
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const dialog = within(await openNewPage());
    const name = dialog.getByRole("textbox", { name: "Name" });

    // When Next is chosen with no name, then with another page's
    await userEvent.click(dialog.getByRole("button", { name: "Next" }));
    expect(dialog.getByText("Name needed")).toBeDefined();
    expect(document.activeElement).toBe(name);
    await userEvent.type(name, "follow-ups{Enter}");

    // Then each is refused under Name, staying on the first step
    expect(dialog.getByText("Another page has that name.")).toBeDefined();
    expect(dialog.queryByRole("textbox", { name: "Column name" })).toBeNull();
  });

  it("adds a Record column with its table and several records", async () => {
    const made = followUps([]);
    const fetch = serverAnswers({
      ...pageAnswers(made),
      "GET /api/session": () => Response.json(linkingMaker),
      "POST /api/private-pages": () =>
        Response.json({ page: made, changeSetId: null }, { status: 201 }),
    });
    renderApp("/help");
    const dialog = within(await openNewPage());
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Name" }),
      "Mentoring{Enter}",
    );
    await userEvent.type(
      await dialog.findByRole("textbox", { name: "New column name" }),
      "Owns",
    );
    const types = dialog.getAllByRole("combobox", { name: "Type" });
    await userEvent.click(types[1] as HTMLElement);
    await userEvent.click(
      await screen.findByRole("option", { name: "Record" }),
    );
    expect(dialog.getByRole("columnheader", { name: "Table" })).toBeDefined();
    await userEvent.click(dialog.getByRole("combobox", { name: "Table" }));
    await userEvent.click(
      await screen.findByRole("option", { name: "Features" }),
    );
    const several = dialog.getByRole("checkbox", { name: "Several records" });
    await userEvent.click(several);
    // Enter goes on to the next row, making no page
    await userEvent.type(several, "{Enter}", { skipClick: true });
    await waitFor(() => {
      expect(document.activeElement).toBe(
        dialog.getByRole("textbox", { name: "New column name" }),
      );
    });
    expect(bodyOf(fetch, "POST", "/api/private-pages")).toEqual([]);
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/private-pages")).toMatchObject([
        {
          columns: [
            { name: "Name" },
            {
              name: "Owns",
              type: "record",
              visibility: "general",
              linkedTable: "features",
              multiple: true,
            },
          ],
        },
      ]);
    });
  });

  it("makes the page with its columns and opens it", async () => {
    // Given the maker, naming a new page
    const made = followUps([]);
    const fetch = serverAnswers({
      ...pageAnswers(made),
      "POST /api/private-pages": () =>
        Response.json(
          { page: made, changeSetId: "40000000-0000-4000-8000-000000000003" },
          { status: 201 },
        ),
    });
    renderApp("/help");
    const dialog = within(await openNewPage());
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Name" }),
      "Reading list{Enter}",
    );

    // When a second column is typed in the empty row and the page is added
    await userEvent.type(
      await dialog.findByRole("textbox", { name: "New column name" }),
      "Author",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));

    // Then the page is asked for with both columns, and opens
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/private-pages")).toEqual([
        {
          name: "Reading list",
          columns: [
            { name: "Name", type: "text", visibility: "general" },
            { name: "Author", type: "text", visibility: "general" },
          ],
        },
      ]);
    });
    expect(
      await screen.findByRole("grid", { name: "Follow-ups" }),
    ).toBeDefined();
    // With focus in its empty row, for its first row to be typed
    await waitFor(() => {
      expect(document.activeElement?.id).toBe(`cell-new-0-${nameField}`);
    });
  });

  it("keeps what is typed straight after Add page, for the new page's first row", async () => {
    const made = followUps([]);
    serverAnswers({
      ...pageAnswers(made),
      "POST /api/private-pages": () =>
        Response.json(
          { page: made, changeSetId: "40000000-0000-4000-8000-000000000003" },
          { status: 201 },
        ),
    });
    renderApp("/help");
    const dialog = within(await openNewPage());
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Name" }),
      "Reading list{Enter}",
    );
    await dialog.findByRole("textbox", { name: "New column name" });
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    // Typed at once, before the new page is drawn
    await userEvent.keyboard("Ask");
    await waitFor(() => {
      expect(
        (
          document.getElementById(
            `cell-new-0-${nameField}-editor`,
          ) as HTMLInputElement | null
        )?.value,
      ).toBe("Ask");
    });
  });

  async function secondColumnTypes() {
    renderApp("/help");
    const dialog = within(await openNewPage());
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Name" }),
      "Reading list{Enter}",
    );
    await userEvent.type(
      await dialog.findByRole("textbox", { name: "New column name" }),
      "Stage",
    );
    const [, type] = dialog.getAllByRole("combobox", { name: "Type" });
    await userEvent.click(type as HTMLElement);
    return dialog;
  }

  it("offers no Record to a role that sees no table it could link to", async () => {
    serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/session": () =>
        Response.json({ ...maker, permissions: ["private-pages:make"] }),
    });
    await secondColumnTypes();
    expect(
      await screen.findByRole("option", { name: "Choice from a list" }),
    ).toBeDefined();
    expect(screen.queryByRole("option", { name: "Record" })).toBeNull();
  });

  it("refuses a choice column with no list, naming it under the list", async () => {
    const fetch = serverAnswers(pageAnswers(followUps([])));
    const dialog = await secondColumnTypes();
    await userEvent.click(
      await screen.findByRole("option", { name: "Choice from a list" }),
    );
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(dialog.getByText("List needed")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/private-pages")).toEqual([]);
  });
});

const toColumns = async (box: HTMLElement, name: string) => {
  const dialog = within(box);
  await userEvent.type(dialog.getByRole("textbox", { name: "Name" }), name);
  await userEvent.click(dialog.getByRole("button", { name: "Next" }));
  return dialog.findByRole("textbox", { name: "New column name" });
};

describe("New page's columns", () => {
  it("go on to the next row on Enter, and keep the page's name on Back", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await userEvent.type(await toColumns(box, "Reading list"), "Author{Enter}");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        dialog.getByRole("textbox", { name: "New column name" }),
      );
    });
    await userEvent.click(dialog.getByRole("button", { name: "Back" }));
    expect(dialog.getByRole("textbox", { name: "Name" })).toHaveProperty(
      "value",
      "Reading list",
    );
  });

  it("offer every type a page's column takes, without Duration or the calculated types", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const box = await openNewPage();
    await userEvent.type(await toColumns(box, "Reading list"), "Author{Enter}");
    const [, type] = within(box).getAllByRole("combobox", { name: "Type" });
    await userEvent.click(type as HTMLElement);
    expect(
      (await screen.findAllByRole("option")).map(
        (option) => option.textContent,
      ),
    ).toEqual([
      "Text",
      "Number",
      "Date",
      "Effort",
      "Checkbox",
      "Choice from a list",
      "Record",
      "Web link",
      "Note",
      "Files",
    ]);
  });

  it("leave out a column removed, and ask for a choice column's list", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/lists": () =>
        Response.json({
          lists: [
            positions,
            { ...positions, id: "old", name: "Old sites", retired: true },
            { ...teamsList, name: "New teams" },
          ],
        }),
      "POST /api/private-pages": () => refusal(500, "Problem"),
    });
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await userEvent.type(await toColumns(box, "Reading list"), "Author{Enter}");
    await userEvent.keyboard("Shelf");
    const [, , shelfType] = dialog.getAllByRole("combobox", { name: "Type" });
    await userEvent.click(shelfType as HTMLElement);
    await userEvent.click(
      await screen.findByRole("option", { name: "Choice from a list" }),
    );
    await userEvent.click(dialog.getByRole("combobox", { name: "List" }));
    // Only a live list is offered, not one retired or only drafted
    expect(
      (await screen.findAllByRole("option")).map(
        (option) => option.textContent,
      ),
    ).toEqual(["Positions"]);
    await userEvent.click(screen.getByRole("option", { name: "Positions" }));
    await userEvent.click(
      dialog.getByRole("button", { name: "Remove Author" }),
    );
    // Focus goes to the column now in its place
    await waitFor(() => {
      expect(document.activeElement).toHaveProperty("value", "Shelf");
    });
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/private-pages")).toEqual([
        {
          name: "Reading list",
          columns: [
            { name: "Name", type: "text", visibility: "general" },
            { name: "Shelf", type: "choice", listId: "positions" },
          ],
        },
      ]);
    });
    // And a failure to make it is named in the dialog
    expect(await dialog.findByRole("alert")).toBeDefined();
  });

  it("go back to the name when the server finds another page has it", async () => {
    serverAnswers({
      ...pageAnswers(followUps([])),
      "POST /api/private-pages": () =>
        refusal(409, "Another page has that name.", { field: "name" }),
    });
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await toColumns(box, "Reading list");
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(
      await dialog.findByText("Another page has that name."),
    ).toBeDefined();
    expect(dialog.getByRole("textbox", { name: "Name" })).toBeDefined();
  });
});

describe("New page at the most pages", () => {
  const atCap = Array.from({ length: privatePageCaps.pages }, (_, index) => ({
    id: `30000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    name: `Fictional Page ${String(index + 1)}`,
    position: index,
  }));

  it("turns off New page in the sidebar, saying why under it", async () => {
    serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(atCap),
    });
    renderApp("/help");
    const reason = await screen.findByText(tooManyPages);
    const newPage = screen.getByRole("button", { name: "New page" });
    expect(newPage).toHaveProperty("disabled", true);
    expect(newPage.getAttribute("aria-describedby")).toBe(reason.id);
  });

  it("names the server's refusal at the cap, keeping the columns and the focus on Add page", async () => {
    serverAnswers({
      ...pageAnswers(followUps([])),
      "POST /api/private-pages": () => refusal(409, tooManyPages),
    });
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await toColumns(box, "Reading list");
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(await dialog.findByRole("alert")).toHaveProperty(
      "textContent",
      tooManyPages,
    );
    expect(
      dialog.getByRole("textbox", { name: "New column name" }),
    ).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        dialog.getByRole("button", { name: "Add page" }),
      );
    });
  });
});

describe("a column named twice", () => {
  it("is refused under its second name, with focus there, and nothing sent", async () => {
    const fetch = serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await userEvent.type(await toColumns(box, "Reading list"), "name");
    await userEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(dialog.getByText("Another column has that name.")).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        dialog.getAllByRole("textbox", { name: "Column name" })[1],
      );
    });
    expect(bodyOf(fetch, "POST", "/api/private-pages")).toEqual([]);
  });
});

describe("leaving New page", () => {
  it("asks before discarding what was typed, and closes on Discard", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const box = await openNewPage();
    const dialog = within(box);
    await userEvent.type(dialog.getByRole("textbox", { name: "Name" }), "R");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    const question = await screen.findByRole("dialog", {
      name: "Discard the new page?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "New page" })).toBeNull();
    });
  });

  it("closes at once with nothing typed", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    await openNewPage();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "New page" })).toBeNull();
    });
  });
});
