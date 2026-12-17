// SPDX-License-Identifier: Apache-2.0

// Tests for a Files column on People: a person's files listed in their details, read from the
// person's place, added there with Undo, and removed after asking, with none; and the read-only
// cell, which opens the details at the files, and takes a pasted screenshot.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bodyOf,
  fictionalFile,
  pastedWhen,
  pasting,
  pinToday,
  recordCell,
  screenshot,
} from "./test-support.tsx";
import { sentTo } from "./test-projects-page.tsx";
import {
  openPeopleWith,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { s1, undone, viewer } from "./test-people-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const documents = {
  id: "f1",
  keyNumber: 1,
  name: "Documents",
  type: "files",
  listId: null,
  visibility: "general",
  multiple: true,
  required: false,
};
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf",
  size: 2048,
};
const photo = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png",
  size: 4,
};

const open = (answers = {}, at = "/people?open=p1", files = [survey]) =>
  openPeopleWith(
    peopleHolding(
      [personWith("p1", "Avery Fictional", "files", { f1: files })],
      [documents],
    ),
    {
      "POST /api/files/f1": () => Response.json(photo, { status: 201 }),
      ...answers,
    },
    at,
  );

// The person's Files cell, with focus, on People with no details open.
const focusedCell = async (answers = {}, files = [survey]) => {
  const fetch = await open(answers, "/people", files);
  await screen.findByRole("grid", { name: "People" });
  const cell = recordCell("p1", "f1") as HTMLElement;
  act(() => {
    cell.focus();
  });
  return { fetch, cell };
};

const uploads = (fetch: Awaited<ReturnType<typeof open>>) =>
  sentTo(fetch).filter((key) => key.startsWith("POST /api/files"));

const addFilesIn = async (details: HTMLElement) => {
  await waitFor(() => {
    expect(document.activeElement).toBe(
      within(details).getByRole("button", { name: "Add files" }),
    );
  });
};

const panel = () => screen.findByRole("region", { name: "Avery Fictional" });

describe("a Files column on People", () => {
  it("adds a file to a person, saving it first, with Undo", async () => {
    const fetch = await open();
    await userEvent.upload(
      await within(await panel()).findByLabelText("Add files to Documents"),
      new File(["png"], "crane.png"),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { files: { f1: [photo.id, survey.id] } },
      ]);
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(undone(fetch)).toEqual([s1]);
    });
  });

  it("reads a file from the person's place", async () => {
    const fetch = await open();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    await userEvent.click(
      await within(await panel()).findByRole("button", { name: survey.name }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => url)).toContain(
        `/api/files/person/p1/f1/${survey.id}`,
      );
    });
  });

  it("shows a person's files to one who may only read them, with no Add files", async () => {
    await open({ "GET /api/session": viewer });
    const details = await panel();
    expect(
      await within(details).findByRole("button", { name: survey.name }),
    ).toBeDefined();
    expect(
      within(details).queryByRole("button", { name: "Add files" }),
    ).toBeNull();
  });

  it("removes a file once asked, offering no Undo", async () => {
    const fetch = await open();
    await userEvent.click(
      await within(await panel()).findByRole("button", {
        name: `Actions for ${survey.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Remove",
      }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { files: { f1: [] } },
      ]);
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(undone(fetch)).toEqual([]);
  });

  it("closes the Remove question alone on Esc, with focus back on the file's ⋯", async () => {
    await open();
    const actions = await within(await panel()).findByRole("button", {
      name: `Actions for ${survey.name}`,
    });
    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    const question = await screen.findByRole("dialog", {
      name: `Remove ${survey.name}?`,
    });
    await userEvent.keyboard("{Shift}");
    expect(question.isConnected).toBe(true);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(await panel()).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(actions);
    });
  });
});

describe("a person's Files cell", () => {
  it("opens the person's details at Add files from Enter", async () => {
    await focusedCell();
    await userEvent.keyboard("{Enter}");
    await addFilesIn(await panel());
  });

  it("puts focus back on the cell as the details it opened close", async () => {
    const { cell } = await focusedCell();
    await userEvent.keyboard("{Enter}");
    await addFilesIn(await panel());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(cell);
    });
  });

  it("puts focus on Add files in the person's details already open", async () => {
    await open();
    const details = await panel();
    act(() => {
      (recordCell("p1", "f1") as HTMLElement).focus();
    });
    await userEvent.keyboard("{Enter}");
    await addFilesIn(details);
  });

  it("opens the person's details at Add files from a double click", async () => {
    const { cell } = await focusedCell();
    await userEvent.dblClick(cell);
    await addFilesIn(await panel());
  });

  it("shows the person's files from one click, with focus still on the cell", async () => {
    const { cell } = await focusedCell();

    await userEvent.click(cell);

    expect(
      await within(await panel()).findByRole("button", { name: survey.name }),
    ).toBeDefined();
    expect(document.activeElement).toBe(cell);
  });

  it("opens the person's details at Add files from its pencil", async () => {
    const { cell } = await focusedCell();
    await userEvent.hover(cell);
    await userEvent.click(
      within(cell).getByRole("button", { name: "Change Documents" }),
    );
    await addFilesIn(await panel());
  });

  it("opens nothing from Enter or typing for one who may only read it", async () => {
    const { cell } = await focusedCell({ "GET /api/session": viewer });
    await userEvent.keyboard("{Enter}a");
    // The pencil shows wherever the details can open, from any key.
    await userEvent.hover(cell);
    expect(within(cell).queryByRole("button", { name: /^Change / })).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Avery Fictional" }),
    ).toBeNull();
  });

  it("offers one who may only read it no pencil, and leaves a paste alone", async () => {
    const { fetch, cell } = await focusedCell({ "GET /api/session": viewer });
    await userEvent.hover(cell);
    expect(within(cell).queryByRole("button", { name: /^Change / })).toBeNull();
    expect(fireEvent.paste(cell, pasting([screenshot()]))).toBe(true);
    expect(uploads(fetch)).toEqual([]);
  });

  it("saves a pasted screenshot first, named by when it was pasted, with Undo", async () => {
    pinToday();
    const { fetch, cell } = await focusedCell();
    fireEvent.paste(cell, pasting([screenshot()]));
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([
        { files: { f1: [photo.id, survey.id] } },
      ]);
    });
    const [, sent] = fetch.mock.calls.find(([url]) =>
      url.endsWith("/api/files/f1"),
    ) as [string, RequestInit];
    expect((sent.body as File).name).toBe(`Screenshot ${pastedWhen}.png`);
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(undone(fetch)).toEqual([s1]);
    });
  });

  it("names a refused screenshot under the person's row, adding none", async () => {
    const full = Array.from({ length: 10 }, (_, index) =>
      fictionalFile(`plan-${String(index)}.pdf`),
    );
    const { fetch, cell } = await focusedCell({}, full);
    fireEvent.paste(cell, pasting([screenshot()]));
    expect(
      await within(screen.getByRole("grid", { name: "People" })).findByText(
        "Documents takes up to 10 files",
      ),
    ).toBeDefined();
    expect(uploads(fetch)).toEqual([]);
  });

  it("leaves pasted text alone", async () => {
    const { fetch, cell } = await focusedCell();
    expect(fireEvent.paste(cell, pasting("crane.png"))).toBe(true);
    expect(uploads(fetch)).toEqual([]);
    expect(bodyOf(fetch, "PATCH", "/api/people/p1")).toEqual([]);
  });

  it("takes no second paste while the first is being added", async () => {
    const { fetch, cell } = await focusedCell({
      "POST /api/files/f1": () => new Promise<Response>(() => undefined),
    });
    fireEvent.paste(cell, pasting([screenshot()]));
    await waitFor(() => {
      expect(uploads(fetch)).toHaveLength(1);
    });
    expect(fireEvent.paste(cell, pasting([screenshot()]))).toBe(false);
    await act(async () => {
      await Promise.resolve();
    });
    expect(uploads(fetch)).toHaveLength(1);
  });

  it("leaves files pasted into the empty row alone", async () => {
    const { fetch } = await focusedCell();
    const empty = document.getElementById("cell-new-0-f1") as HTMLElement;
    act(() => {
      empty.focus();
    });
    expect(fireEvent.paste(empty, pasting([screenshot()]))).toBe(true);
    expect(uploads(fetch)).toEqual([]);
  });
});
