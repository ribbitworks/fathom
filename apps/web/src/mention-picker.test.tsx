// SPDX-License-Identifier: Apache-2.0

// Tests for mentioning with @ in a message: the accounts offered, highlighting as every picker does,
// picking from the keyboard or the pointer, even before the accounts come, the mention a message
// keeps, shown by the account's current name, the list drawn above the side panels; and no @ list in a
// note.

import { mentionMarkdown } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  messageWriting,
  noteWriting,
  useNoteWriter,
  type WritingSetup,
} from "./note-writer.tsx";
import pickerClasses from "./suggestion-list.module.css";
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

// The server: offering every reader, once the test lets it answer, and naming the accounts mentioned.
function server({ failing: failingAtFirst = false } = {}) {
  let failing = failingAtFirst;
  const held: (() => void)[] = [];
  let holding = false;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/accounts/named") {
      const { accounts } = JSON.parse(init?.body as string) as {
        accounts: string[];
      };
      return Response.json({
        accounts: readers
          .filter(({ id }) => accounts.includes(id))
          .map(({ id, name }) => ({ id, name, reads: true })),
      });
    }
    if (holding) {
      await new Promise<void>((resolve) => {
        held.push(resolve);
      });
    }
    if (failing) return new Response(null, { status: 500 });
    return Response.json({ accounts: readers });
  });
  vi.stubGlobal("fetch", fetch);
  return {
    fetch,
    hold: () => {
      holding = true;
    },
    recover: () => {
      failing = false;
    },
    answer: () => {
      holding = false;
      held.splice(0).forEach((resolve) => {
        resolve();
      });
    },
  };
}

function Writer({ setup, note }: { setup: WritingSetup; note: string }) {
  return useNoteWriter({ id: "writer", note, setup }).writer;
}

function writing(note = "", given?: WritingSetup) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const setup = given ?? messageWriting(subject, client);
  render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={testTheme}>
        <Writer setup={setup} note={note} />
      </MantineProvider>
    </QueryClientProvider>,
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

// A picked account is followed by a space, which a message's Markdown writes this way at its end.
const space = "&#x20;";

describe("mentioning in a message", () => {
  it("lists the discussion's readers by name and role, with none highlighted until something is typed", async () => {
    const { fetch } = server();
    const content = writing();
    await userEvent.keyboard("@");
    const list = await screen.findByRole("listbox", { name: "Accounts" });
    expect(list.textContent).toBe(
      "Fictional Feature LeadPlannerFictional Team MemberViewer",
    );
    expect(highlighted()).toEqual([]);
    expect(content.getAttribute("aria-controls")).toBe(list.id);
    expect(content.getAttribute("aria-activedescendant")).toBeNull();
    expect(fetch.mock.calls[0]?.[0]).toBe(
      `/api/discussions/feature/${subject.id}/mentionable`,
    );
    await userEvent.keyboard("{Enter}");
    expect(content.getAttribute("aria-controls")).toBeNull();
    expect(await written()).toBe("@");
  });

  it("draws the list on the page's body, raised to the drop-down layer above the side panels", async () => {
    server();
    writing();
    await userEvent.keyboard("@");
    const list = await screen.findByRole("listbox", { name: "Accounts" });
    expect(list.closest(`.${String(pickerClasses.layer)}`)?.parentElement).toBe(
      document.body,
    );
  });

  it("highlights the first match once something is typed, and Enter mentions it, shown by its name", async () => {
    server();
    const content = writing();
    await userEvent.keyboard("Ask @mem");
    await waitFor(() => {
      expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    });
    expect(content.getAttribute("aria-activedescendant")).toBe(
      screen.getByRole("option", { selected: true }).id,
    );
    await userEvent.keyboard("{Enter}to look");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(await screen.findByText("@Fictional Team Member")).toBeDefined();
    expect(await written()).toBe(
      `Ask ${mentionMarkdown("member", "Fictional Team Member")} to look`,
    );
  });

  it("narrows the accounts kept as each letter is typed, asking the server nothing more", async () => {
    const { fetch } = server();
    writing();
    await userEvent.keyboard("@");
    await screen.findByRole("listbox");
    const asked = fetch.mock.calls.length;
    await userEvent.keyboard("t");
    expect(
      screen.getAllByRole("option").map(({ textContent }) => textContent),
    ).toEqual(["Fictional Team MemberViewer"]);
    await userEvent.keyboard("{Backspace}{Backspace} @fea");
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    expect(fetch.mock.calls.length).toBe(asked);
  });

  it("mentions the first match on Enter pressed before the accounts come", async () => {
    const { hold, answer } = server();
    hold();
    writing();
    await userEvent.keyboard("@lea{Enter}");
    answer();
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).toBeNull();
    });
    expect(await written()).toBe(
      `${mentionMarkdown("lead", "Fictional Feature Lead")}${space}`,
    );
  });

  it("drops an Enter waiting for the accounts once more is typed, picking nothing", async () => {
    const { hold, answer } = server();
    hold();
    writing();
    await userEvent.keyboard("@lea{Enter}d");
    answer();
    await screen.findByRole("option", { name: /Fictional Feature Lead/u });
    expect(await written()).toBe("@lead");
  });

  it("never picks for an Enter that waited at an @ left behind, at the next @", async () => {
    const { hold, answer } = server();
    hold();
    writing();
    await userEvent.keyboard("@lea{Enter}x hi @");
    answer();
    await screen.findByRole("option", { name: /Fictional Feature Lead/u });
    expect(await written()).toBe("@leax hi @");
  });

  it("keeps the bold being typed through a mention picked and the words after it", async () => {
    server();
    writing();
    await userEvent.keyboard("{Control>}b{/Control}Ask @lea");
    await screen.findByRole("option", { name: /Fictional Feature Lead/u });
    await userEvent.keyboard("{Enter}now");
    const markdown = await written();
    expect(markdown).toContain(`[**@Fictional Feature Lead**](mention:lead)`);
    expect(markdown).toMatch(/\*\*now\*\*$/u);
  });

  it("leaves one space after a mention picked before a space already there", async () => {
    server();
    const content = writing(`Ask:${space}there`);
    // The writer starts after what it holds, once drawn, so the cursor is then put before the space,
    // after a colon, since the editor ignores a cursor moved to the very start just after focus.
    const text = content.querySelector("p")?.firstChild ?? null;
    await waitFor(() => {
      expect(getSelection()?.focusOffset).toBe(text?.textContent?.length);
    });
    act(() => {
      getSelection()?.collapse(text, "Ask:".length);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await userEvent.keyboard("@lea");
    await screen.findByRole("option", { name: /Fictional Feature Lead/u });
    await userEvent.keyboard("{Enter}");
    expect(await written()).toBe(
      `Ask:${mentionMarkdown("lead", "Fictional Feature Lead")} there`,
    );
  });

  it("starts a new list from its own first match, wherever the last was highlighted", async () => {
    server();
    writing();
    await userEvent.keyboard("@f");
    await waitFor(() => {
      expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    });
    await userEvent.keyboard("{ArrowDown}");
    expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    await userEvent.keyboard("e");
    await waitFor(() => {
      expect(screen.getAllByRole("option")).toHaveLength(1);
    });
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
  });

  it("moves with the arrow keys from the first or the last, round from the last to the first, and Tab mentions the one highlighted", async () => {
    server();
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

  it("moves up from the last, and mentions the account pointed at and clicked", async () => {
    server();
    writing();
    await userEvent.keyboard("@");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowUp}");
    expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    const option = screen.getByText("Fictional Feature Lead");
    await userEvent.hover(option);
    expect(highlighted()).toEqual(["Fictional Feature LeadPlanner"]);
    await userEvent.click(option);
    expect(await written()).toBe(
      `${mentionMarkdown("lead", "Fictional Feature Lead")}${space}`,
    );
  });

  it("scrolls to the account the arrow keys move to, and highlights it alone, wherever the pointer rests", async () => {
    server();
    const scrolledTo: (string | null)[] = [];
    const scrolled = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(function (this: Element) {
        scrolledTo.push(this.textContent);
      });
    writing();
    await userEvent.keyboard("@");
    await screen.findByRole("listbox");
    const option = screen.getByText("Fictional Feature Lead");
    await userEvent.hover(option);
    scrolledTo.length = 0;
    await userEvent.keyboard("{ArrowDown}");
    expect(scrolledTo).toEqual(["Fictional Team MemberViewer"]);
    expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);

    // Scrolling the list under a resting pointer enters an option without moving over it
    fireEvent.pointerEnter(option);
    expect(highlighted()).toEqual(["Fictional Team MemberViewer"]);
    scrolled.mockRestore();
  });

  it("lists with a full-width ＠, and after words written without spaces", async () => {
    server();
    writing();
    await userEvent.keyboard("確認＠");
    expect(await screen.findByRole("listbox")).toBeDefined();
  });

  it("lists no one for the @ of an email address", async () => {
    const { fetch } = server();
    writing();
    await userEvent.keyboard("mail@");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says when no one matches, and Esc closes the list, keeping what is typed", async () => {
    server();
    writing();
    await userEvent.keyboard("@zz");
    expect(await screen.findByText("No matches")).toBeDefined();
    await userEvent.keyboard("{ArrowDown}{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("No matches")).toBeNull();
    });
    expect(await written()).toBe("@zz");
  });

  it("says No matches for an @ alone where no one else reads the discussion", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ accounts: [] }))),
    );
    writing();
    await userEvent.keyboard("@");
    expect(await screen.findByText("No matches")).toBeDefined();
  });

  it("says when the readers can't be listed", async () => {
    server({ failing: true });
    writing();
    await userEvent.keyboard("@");
    expect(
      await screen.findByText("Accounts couldn't be listed."),
    ).toBeDefined();
  });

  it("reads the readers again as more is typed after they couldn't be listed", async () => {
    const { recover } = server({ failing: true });
    writing();
    await userEvent.keyboard("@");
    await screen.findByText("Accounts couldn't be listed.");
    recover();
    await userEvent.keyboard("lea");
    expect((await screen.findByRole("option")).textContent).toBe(
      "Fictional Feature LeadPlanner",
    );
  });

  it("keeps a message's mentions through the editor and the Markdown, shown by current name", async () => {
    server();
    const message = `Ask ${mentionMarkdown("lead", "Fictional Old Name")}`;
    writing(message);
    expect(await screen.findByText("@Fictional Feature Lead")).toBeDefined();
    expect(screen.queryByText(/Old Name/u)).toBeNull();
    expect(await written()).toBe(message);
    await userEvent.click(screen.getByText("Editor"));
    expect(await screen.findByText("@Fictional Feature Lead")).toBeDefined();
    expect(await written()).toBe(message);
  });
});

describe("a note", () => {
  it("lists no one on @", async () => {
    const { fetch } = server();
    writing("", noteWriting);
    await userEvent.keyboard("@");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
