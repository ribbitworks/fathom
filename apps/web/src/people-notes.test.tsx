// SPDX-License-Identifier: Apache-2.0

// Tests for Note columns on the People page, with the server's responses simulated: a note in its
// cell and its panel, saving, reading, clearing and pasting it, its drafts, and searching by it.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { background, bodyOf, changesSent, chooseIn } from "./test-support.tsx";
import { cell, discardFirstDraft, peopleOpener } from "./test-people-cells.tsx";
import {
  avery,
  averyNote,
  blake,
  editor,
  peopleAnswer,
  s1,
  saved,
  session,
  viewer,
} from "./people-note-fixtures.ts";

// The test browser lays nothing out, so the editor's measurements of where text is find nothing.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const openPeople = peopleOpener(peopleAnswer, editor);

const panel = () => screen.findByRole("region", { name: /^Background for / });

describe("a Note column", () => {
  it("asks before Add discards a new person's note being changed", async () => {
    await openPeople();
    await userEvent.click(screen.getByRole("button", { name: "New person" }));
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Name" }),
      "Fictional Starter",
    );
    await userEvent.type(screen.getByRole("textbox", { name: "ID" }), "E9");
    await userEvent.click(
      screen.getByRole("button", { name: "Change Position" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Fictional Engineer" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Open Background" }),
    );
    const opened = await screen.findByRole("region", {
      name: "Background for New person",
    });
    await userEvent.click(within(opened).getByText("Markdown"));
    await userEvent.type(
      within(opened).getByRole("textbox", { name: "Markdown" }),
      "Words",
    );
    await userEvent.click(
      within(screen.getByRole("region", { name: "New person" })).getByRole(
        "button",
        { name: "Add" },
      ),
    );
    expect(
      await screen.findByText("Discard changes to the note?"),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Keep writing" }));
    expect(
      screen.getByRole("region", { name: "Background for New person" }),
    ).toBeTruthy();
  });

  it("keeps what is entered in a new person's form while its note is written", async () => {
    await openPeople();
    await userEvent.click(screen.getByRole("button", { name: "New person" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Open Background" }),
    );
    const opened = await screen.findByRole("region", {
      name: "Background for New person",
    });
    await userEvent.click(within(opened).getByText("Markdown"));
    await userEvent.type(
      within(opened).getByRole("textbox", { name: "Markdown" }),
      "Words",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Change Position" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Fictional Engineer" }),
    );
    await userEvent.click(within(opened).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "Background for New person" }),
      ).toBeNull();
    });
    const details = screen.getByRole("region", { name: "New person" });
    expect(within(details).getByText("Words")).toBeTruthy();
    expect(within(details).getByText("Fictional Engineer")).toBeTruthy();
  });

  it("previews each note's words in its cell", () => {
    return openPeople().then(() => {
      expect(cell("p1").textContent).toBe("Joined from the platform team");
      expect(cell("p2").textContent).toBe("");
    });
  });

  it("opens the note's panel with a click, and saves the note written there", async () => {
    const fetch = await openPeople({ "PATCH /api/people/p1": saved });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    await userEvent.click(within(opened).getByText("Markdown"));
    const markdown = within(opened).getByRole("textbox", { name: "Markdown" });
    expect((markdown as HTMLTextAreaElement).value).toBe(averyNote);
    await userEvent.type(markdown, " in 2026");
    await userEvent.click(within(opened).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { notes: { f1: `${averyNote} in 2026` } },
      ]);
    });
  });

  it("opens the note's panel with Enter, and closes it with Cancel, saving nothing", async () => {
    const fetch = await openPeople();
    act(() => {
      cell("p2").focus();
    });
    await userEvent.keyboard("{Enter}");
    const opened = await panel();
    await userEvent.click(
      within(opened).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Background for / }),
      ).toBeNull();
    });
    expect(bodyOf(fetch, "PATCH", "/api/people/p2")).toEqual([]);
  });

  it("puts focus in a filled note's panel when Enter opens it to read", async () => {
    // Given a person whose note is filled
    await openPeople();

    // When their note's cell is opened with Enter
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("{Enter}");

    // Then focus is on the note's title in its panel
    const opened = await panel();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(opened).getByRole("heading", { name: /^Background/ }),
      );
    });
  });

  it("keeps keys and pasting in the panel from reaching the table", async () => {
    const fetch = await openPeople({ "PATCH /api/people/p1": saved });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    await userEvent.click(within(opened).getByText("Markdown"));
    const markdown = within(opened).getByRole("textbox", { name: "Markdown" });
    await userEvent.click(markdown);
    await userEvent.keyboard("{Delete}{ArrowDown}");
    await userEvent.paste("Pasted\tcells\nhere");
    expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([]);
    expect(screen.getByRole("region", { name: /^Background for / })).toBe(
      opened,
    );
  });

  it("shows the note, read only, to those who may not change it", async () => {
    await openPeople({}, viewer);
    fireEvent.click(cell("p1"));
    const opened = await panel();
    expect(within(opened).getByText("Joined").tagName).toBe("STRONG");
    expect(within(opened).queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("opens read only with Enter where the note may not change", async () => {
    await openPeople({}, viewer);
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("{Enter}");
    const opened = await panel();
    await userEvent.click(
      within(opened).getByRole("button", { name: "Close note" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(cell("p1"));
    });
  });

  it("is resized by its edge, and puts focus back on its cell once saved", async () => {
    await openPeople({ "PATCH /api/people/p1": saved });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    expect(
      screen.getByRole("separator", { name: "Resize Background" }),
    ).toBeDefined();
    await userEvent.click(within(opened).getByText("Editor"));
    await userEvent.click(within(opened).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(cell("p1"));
    });
  });

  it("keeps other notes from opening until it is saved or cancelled", async () => {
    await openPeople();
    fireEvent.click(cell("p1"));
    const opened = await panel();
    await userEvent.click(within(opened).getByText("Editor"));
    fireEvent.click(cell("p2"));
    act(() => {
      cell("p2").focus();
    });
    await userEvent.keyboard("x");
    expect(screen.getByRole("region", { name: /^Background for / })).toBe(
      opened,
    );
    expect(opened.textContent).toContain("Joined from the platform team");
  });

  it("opens a note as it reads, and an empty one ready to write", async () => {
    await openPeople();
    fireEvent.click(cell("p1"));
    const opened = await panel();
    expect(within(opened).queryByRole("textbox", { name: "Note" })).toBeNull();
    await userEvent.click(
      within(opened).getByRole("button", { name: "Close note" }),
    );
    fireEvent.doubleClick(cell("p2"));
    expect(
      await within(await panel()).findByRole("textbox", { name: "Note" }),
    ).toBeDefined();
  });

  it("turns the note one click opened to its editor on a second, ready to type at its end", async () => {
    await openPeople();
    const note = cell("p1");

    await userEvent.dblClick(note);

    const writer = await within(await panel()).findByRole("textbox", {
      name: "Note",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(writer);
    });
  });

  it("leaves a note in Markdown as it is when its cell is clicked twice", async () => {
    await openPeople();
    await userEvent.click(cell("p1"));
    await userEvent.click(within(await panel()).getByText("Markdown"));

    await userEvent.dblClick(cell("p1"));

    expect(
      within(await panel()).getByRole("textbox", { name: "Markdown" }),
    ).toBeDefined();
  });

  it("opens an empty note to write on a second click, and leaves it open on Esc in another cell", async () => {
    await openPeople();

    await userEvent.dblClick(cell("p2"));
    await within(await panel()).findByRole("textbox", { name: "Note" });
    fireEvent.keyDown(cell("p1"), { key: "Escape" });

    expect(await panel()).toBeDefined();
  });

  it("keeps focus in a note's cell as one click opens it, and closes it with Esc there", async () => {
    await openPeople();
    const note = cell("p1");

    await userEvent.click(note);
    await panel();
    expect(document.activeElement).toBe(note);
    await userEvent.keyboard("{Escape}");

    expect(
      screen.queryByRole("region", { name: /^Background for / }),
    ).toBeNull();
    expect(document.activeElement).toBe(note);
  });

  it("shows above the Metrics panel while both are open, and lets the table be used while the note is only read", async () => {
    await openPeople();
    await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
    await screen.findByRole("region", { name: "Metrics" });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    const metrics = screen.getByRole("region", { name: "Metrics" });
    expect(
      opened.compareDocumentPosition(metrics) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen
        .getByRole("separator", { name: "Resize Background and metrics" })
        .getAttribute("aria-controls"),
    ).toBe(`${opened.id} ${metrics.id}`);
    expect(
      screen.getByRole("separator", {
        name: "Resize heights of Background and metrics",
      }),
    ).toBeDefined();
    fireEvent.doubleClick(cell("p2"));
    expect(
      await within(await panel()).findByRole("textbox", { name: "Note" }),
    ).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
    expect(screen.queryByRole("region", { name: "Metrics" })).toBeNull();
    expect(await panel()).toBeDefined();
  });

  it("stays open, and saves to its person, while their row is searched away", async () => {
    const fetch = await openPeople({ "PATCH /api/people/p1": saved });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search people" }),
      "Blake",
    );
    await waitFor(() => {
      expect(cell("p1")).toBeNull();
    });
    await userEvent.click(within(opened).getByText("Markdown"));
    await userEvent.type(
      within(opened).getByRole("textbox", { name: "Markdown" }),
      " still",
    );
    await userEvent.click(within(opened).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { notes: { f1: `${averyNote} still` } },
      ]);
    });
    expect(
      screen.queryByRole("region", { name: /^Background for / }),
    ).toBeNull();
  });

  it("closes a note only shown once its row is searched away", async () => {
    await openPeople({}, viewer);
    fireEvent.click(cell("p1"));
    await panel();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search people" }),
      "Blake",
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Background for / }),
      ).toBeNull();
    });
  });

  it("keeps Delete, typing and pasting in the table from changing anything while a note is written", async () => {
    const fetch = await openPeople({
      "PATCH /api/people/p1": saved,
      "PATCH /api/people/p2": saved,
      "POST /api/people": saved,
    });
    fireEvent.click(cell("p1"));
    await userEvent.click(within(await panel()).getByText("Editor"));
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("{Delete}");
    const name = document.querySelector(
      '[id^="cell-new-"][id$="-preferredName"]',
    ) as HTMLElement;
    act(() => {
      name.focus();
    });
    await userEvent.paste("Casey Fictional\tE3\n");
    expect(changesSent(fetch)).toEqual([]);
  });

  it("stays open with what was written, saying why, when the note is refused", async () => {
    await openPeople({
      "GET /api/people": () =>
        Response.json({
          people: [avery, blake],
          fields: [{ ...background, required: true }],
          order: ["preferredName", "employeeId", "f1"],
        }),
    });
    fireEvent.click(cell("p1"));
    const opened = await panel();
    await userEvent.click(within(opened).getByText("Editor"));
    await userEvent.click(
      within(opened).getByRole("button", { name: "Clear" }),
    );
    await userEvent.click(within(opened).getByRole("button", { name: "Save" }));
    expect((await within(opened).findByRole("alert")).textContent).not.toBe("");
    expect(screen.getByRole("region", { name: /^Background for / })).toBe(
      opened,
    );
  });

  it("opens read only with F2", async () => {
    await openPeople({}, viewer);
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("{F2}");
    expect(await panel()).toBeDefined();
  });

  it("does nothing with typing", async () => {
    await openPeople();
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("x");
    expect(
      screen.queryByRole("region", { name: /^Background for / }),
    ).toBeNull();
    expect(cell("p1").textContent).toBe("Joined from the platform team");
  });

  it("clears a note with Delete", async () => {
    const fetch = await openPeople({ "PATCH /api/people/p1": saved });
    act(() => {
      cell("p1").focus();
    });
    await userEvent.keyboard("{Delete}");
    expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
      { notes: { f1: null } },
    ]);
  });

  it("keeps only what notes allow from text pasted into new rows", async () => {
    const fetch = await openPeople({
      "POST /api/people": () =>
        Response.json({ ids: ["p3"], changeSetId: s1 }, { status: 201 }),
    });
    const name = document.querySelector(
      '[id^="cell-new-"][id$="-preferredName"]',
    ) as HTMLElement;
    act(() => {
      name.focus();
    });
    await userEvent.paste(
      "Casey Fictional\tE3\t# Moved <mark>teams</mark>\tFictional Engineer\n",
    );
    expect(bodyOf(fetch, "POST", "/api/people")).toEqual([
      {
        people: [
          {
            preferredName: "Casey Fictional",
            employeeId: "E3",
            positionId: "position-1",
            values: {},
            links: {},
            notes: { f1: "# Moved teams" },
          },
        ],
      },
    ]);
  });

  it("names a drafted note's live words to assistive technology", async () => {
    await openPeople({
      "GET /api/people": peopleAnswer([
        {
          ...avery,
          notes: { f1: "Changed **note**" },
          draft: {
            action: "changed",
            changed: ["f1"],
            live: { values: {}, links: {}, notes: { f1: averyNote } },
            state: "waiting",
            madeBy: "Fictional Editor",
            madeAt: "2026-11-06T09:00:00.000Z",
          },
        },
        blake,
      ]),
    });
    expect(cell("p1").textContent).toContain(
      "draft, live Joined from the platform team",
    );
  });

  it("shows the live note again once its draft is discarded", async () => {
    const drafted = {
      ...avery,
      notes: { f1: "Changed **note**" },
      draft: {
        action: "changed",
        changed: ["f1"],
        live: { values: {}, links: {}, notes: { f1: averyNote } },
        state: "waiting",
        madeBy: null,
        madeAt: null,
        discardable: true,
      },
    };
    await discardFirstDraft({
      open: openPeople,
      answer: peopleAnswer,
      drafted,
      live: avery,
      others: [blake],
      saved,
    });
    await waitFor(() => {
      expect(cell("p1").textContent).toBe("Joined from the platform team");
    });
  });

  it("is found by searching its words", async () => {
    await openPeople();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search people" }),
      "platform",
    );
    await waitFor(() => {
      expect(cell("p2")).toBeNull();
    });
    expect(cell("p1")).not.toBeNull();
  });

  it("is added from the column dialog with its own visibility, and no list", async () => {
    const fetch = await openPeople(
      {
        "POST /api/people/columns": () =>
          Response.json(
            {
              field: { ...background, id: "f2", name: "Reviews" },
              changeSetId: s1,
            },
            { status: 201 },
          ),
      },
      session([
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "plan:view",
        "features:view",
        "personal:view",
        "data:classify",
      ]),
    );
    await userEvent.click(screen.getByRole("button", { name: "New column" }));
    const dialog = await screen.findByRole("dialog", { name: "New column" });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Reviews");
    await chooseIn(dialog, "Type", "Note");
    expect(within(dialog).queryByLabelText("List")).toBeNull();
    fireEvent.click(within(dialog).getByRole("radio", { name: /^Personal/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/people/columns")).toEqual([
        {
          name: "Reviews",
          type: "note",
          visibility: "personal",
          multiple: false,
          required: false,
        },
      ]);
    });
  });
});
