// SPDX-License-Identifier: Apache-2.0

// Tests for mentioning with @ in a message: the accounts offered, highlighting as every picker does,
// picking from the keyboard or the pointer, and the mention a message keeps; and no @ list in a note.

import { mentionMarkdown } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  messageWriting,
  noteWriting,
  useNoteWriter,
  type WritingSetup,
} from "./note-writer.tsx";
import { testTheme } from "./test-support.tsx";

beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const subject = {
  kind: "feature",
  id: "00000000-0000-4000-8000-000000000009",
} as const;

const readers = [
  { id: "lead", name: "Fictional Feature Lead", role: "Planner" },
  { id: "member", name: "Fictional Team Member", role: "Viewer" },
];

// The server, offering the readers whose names hold a word starting with what is typed.
function serverReaders(failing = false) {
  const fetch = vi.fn((url: string) => {
    if (failing) return Promise.resolve(new Response(null, { status: 500 }));
    const typed = (
      new URL(url, "https://fathom.test").searchParams.get("q") ?? ""
    ).toLowerCase();
    return Promise.resolve(
      Response.json({
        accounts: readers.filter(({ name }) =>
          name
            .toLowerCase()
            .split(" ")
            .some((word) => word.startsWith(typed)),
        ),
      }),
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// A picked account is followed by a space, which a message's Markdown writes this way at its end.
const space = "&#x20;";

function Writer({
  setup,
  mentions,
}: {
  setup: WritingSetup;
  mentions: boolean;
}) {
  const { writer } = useNoteWriter({
    id: "writer",
    note: "",
    setup,
    mentionsOf: mentions ? subject : undefined,
  });
  return writer;
}

function writing(setup = messageWriting, mentions = true) {
  render(
    <MantineProvider theme={testTheme}>
      <Writer setup={setup} mentions={mentions} />
    </MantineProvider>,
  );
  const content = screen.getByRole("textbox", { name: setup.name });
  act(() => {
    content.focus();
  });
  return content;
}

// What is written, as the Markdown view shows it.
async function written() {
  await userEvent.click(screen.getByText("Markdown"));
  return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Markdown" })
    .value;
}

const highlighted = () =>
  screen
    .queryAllByRole("option")
    .filter((option) => option.getAttribute("aria-selected") === "true")
    .map((option) => option.textContent);

describe("mentioning in a message", () => {
  it("lists the discussion's readers by name and role, with none highlighted until something is typed", async () => {
    const fetch = serverReaders();
    writing();
    await userEvent.keyboard("@");
    const list = await screen.findByRole("listbox", { name: "Accounts" });
    expect(list.textContent).toBe(
      "Fictional Feature LeadPlannerFictional Team MemberViewer",
    );
    expect(highlighted()).toEqual([]);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      `/api/discussions/feature/${subject.id}/mentionable?q=`,
    );
    await userEvent.keyboard("{Enter}");
    expect(await written()).toBe("@");
  });

  it("highlights the first match once something is typed, and Enter mentions it", async () => {
    serverReaders();
    writing();
    await userEvent.keyboard("Ask @mem");
    await waitFor(() => {
      expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    });
    await userEvent.keyboard("{Enter}to look");
    expect(await written()).toBe(
      `Ask ${mentionMarkdown("member", "Fictional Team Member")} to look`,
    );
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("moves with the arrow keys from the first or the last, round from the last to the first, and Tab mentions the one highlighted", async () => {
    serverReaders();
    writing();
    await userEvent.keyboard("@");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowDown}");
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    await userEvent.keyboard("{Escape} @");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowUp}");
    expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    await userEvent.keyboard("{ArrowDown}");
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    await userEvent.keyboard("{Tab}");
    expect(await written()).toBe(
      `@ ${mentionMarkdown("lead", "Fictional Feature Lead")}${space}`,
    );
  });

  it("mentions the account clicked", async () => {
    serverReaders();
    writing();
    await userEvent.keyboard("@");
    await userEvent.click(await screen.findByText("Fictional Team Member"));
    expect(await written()).toBe(
      `${mentionMarkdown("member", "Fictional Team Member")}${space}`,
    );
  });

  it("says when no one matches, and Esc closes the list, keeping what is typed", async () => {
    serverReaders();
    writing();
    await userEvent.keyboard("@zz");
    expect(await screen.findByText("No matches")).toBeDefined();
    await userEvent.keyboard("{ArrowDown}{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("No matches")).toBeNull();
    });
    expect(await written()).toBe("@zz");
  });

  it("offers no one when the readers can't be listed", async () => {
    serverReaders(true);
    writing();
    await userEvent.keyboard("@");
    expect(await screen.findByText("No matches")).toBeDefined();
  });
});

describe("a note", () => {
  it("lists no one on @", async () => {
    const fetch = serverReaders();
    writing(noteWriting, false);
    await userEvent.keyboard("@");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
