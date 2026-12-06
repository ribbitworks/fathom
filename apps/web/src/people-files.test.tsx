// SPDX-License-Identifier: Apache-2.0

// Tests for a Files column on People: a person's files listed in their details, read from the
// person's place, added there with Undo, and removed after asking, with none.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf } from "./test-support.tsx";
import {
  openPeopleWith,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { s1, undone, viewer } from "./test-people-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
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

const open = (answers = {}) =>
  openPeopleWith(
    peopleHolding(
      [personWith("p1", "Avery Fictional", "files", { f1: [survey] })],
      [documents],
    ),
    {
      "POST /api/files/f1": () => Response.json(photo, { status: 201 }),
      ...answers,
    },
    "/people?open=p1",
  );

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
