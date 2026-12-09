// SPDX-License-Identifier: Apache-2.0

// Tests for linking records by key in a note or a message: the records # offers, picking one, a
// whole key typed and a Fathom link pasted going in as the key, and words left as written.

import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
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

const toLink = [
  { kind: "hire", keyNumber: 3, name: "Fictional Report Writer" },
  { kind: "feature", keyNumber: 9, name: "Fictional Report Builder" },
  { kind: "feature", keyNumber: 4, name: "Fictional Offline Sync" },
];

// The server: listing the records given to link, once the test lets it answer when held, unless
// failing, and naming none.
function server({ failing = false, records = toLink } = {}) {
  const held: (() => void)[] = [];
  let holding = false;
  const fetch = vi.fn(async (url: string) => {
    if (url !== "/api/records/to-link") {
      return Response.json({ accounts: [], records: [] });
    }
    if (holding) {
      await new Promise<void>((resolve) => {
        held.push(resolve);
      });
    }
    return failing
      ? new Response(null, { status: 500 })
      : Response.json({ records });
  });
  vi.stubGlobal("fetch", fetch);
  return Object.assign(fetch, {
    hold: () => {
      holding = true;
    },
    answer: () => {
      holding = false;
      held.splice(0).forEach((resolve) => {
        resolve();
      });
    },
  });
}

const listings = (fetch: ReturnType<typeof server>) =>
  fetch.mock.calls.filter(([url]) => url === "/api/records/to-link").length;

function Writer({ setup }: { setup: WritingSetup }) {
  return useNoteWriter({ id: "writer", note: "", setup }).writer;
}

function writing(given?: WritingSetup) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const setup = given ?? messageWriting(subject, client);
  render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={testTheme}>
        <Writer setup={setup} />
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

const origin = window.location.origin;

describe("linking a record with #", () => {
  it("lists nothing for # alone, but starts reading the records to link", async () => {
    const fetch = server();
    writing();
    await userEvent.keyboard("#");
    expect(screen.queryByRole("listbox")).toBeNull();
    await waitFor(() => {
      expect(listings(fetch)).toBe(1);
    });
  });

  it("lists the records found by what is typed, each by key and name with its kind, the first highlighted", async () => {
    server();
    writing();
    await userEvent.keyboard("#rep");
    const list = await screen.findByRole("listbox", { name: "Records" });
    expect(list.textContent).toBe(
      "#FEATURE-9 Fictional Report BuilderFeature#HIRE-3 Fictional Report WriterPlanned hire",
    );
    await waitFor(() => {
      expect(
        screen.getByRole("option", { selected: true }).textContent,
      ).toContain("FEATURE-9");
    });
  });

  it("puts the record picked in as its key, with a space after it", async () => {
    server();
    writing();
    await userEvent.keyboard("Same as #rep");
    await screen.findByRole("listbox", { name: "Records" });
    await userEvent.keyboard("{ArrowDown}{Enter}first");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(await written()).toBe("Same as #HIRE-3 first");
  });

  it("reads the records to link once, narrowing them as each letter is typed", async () => {
    const fetch = server();
    writing();
    await userEvent.keyboard("#fictional");
    await waitFor(() => {
      expect(screen.queryAllByRole("option")).toHaveLength(3);
    });
    await userEvent.keyboard(" and #off");
    await waitFor(() => {
      expect(screen.queryAllByRole("option")).toHaveLength(1);
    });
    expect(listings(fetch)).toBe(1);
  });

  it("picks the first record found by a name's words on Enter pressed before the records come", async () => {
    const fetch = server();
    fetch.hold();
    const content = writing();
    await userEvent.keyboard("See #rep");
    await waitFor(() => {
      expect(listings(fetch)).toBe(1);
    });
    await userEvent.keyboard("{Enter}");
    fetch.answer();
    await waitFor(() => {
      expect(content.textContent).toContain("#FEATURE-9");
    });
    // A space ending a message is written this way in its Markdown.
    expect(await written()).toBe("See #FEATURE-9&#x20;");
  });

  it("picks a whole key's own record on Enter pressed before the records come, and no other", async () => {
    const fetch = server({
      records: [{ kind: "feature", keyNumber: 90, name: "Fictional Report" }],
    });
    fetch.hold();
    writing();
    await userEvent.keyboard("See #feature-9");
    await waitFor(() => {
      expect(listings(fetch)).toBe(1);
    });
    await userEvent.keyboard("{Enter}");
    fetch.answer();
    expect(await written()).toBe("See #feature-9");
  });

  it("lists nothing for a # inside a word", async () => {
    const fetch = server();
    writing();
    await userEvent.keyboard("C#sharp");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says when the records can't be listed", async () => {
    server({ failing: true });
    writing();
    await userEvent.keyboard("#rep");
    expect(
      await screen.findByText("Records couldn't be listed."),
    ).toBeDefined();
  });

  it("offers records in a note too", async () => {
    server();
    writing(noteWriting);
    await userEvent.keyboard("#rep");
    expect(
      await screen.findByRole("listbox", { name: "Records" }),
    ).toBeDefined();
  });
});

describe("a key typed or a link pasted", () => {
  it.each([
    ["#feature-9", "#FEATURE-9"],
    ["#feature-9,", "#FEATURE-9,"],
    [`${origin}/go/feature/9`, "#FEATURE-9"],
    [`${origin}/go/feature/9.`, "#FEATURE-9."],
  ])("writes %j typed with a space after it as %j", async (typed, key) => {
    server();
    writing();
    await userEvent.keyboard(`See ${typed} first`);
    expect(await written()).toBe(`See ${key} first`);
  });

  it.each([
    ["#FEATURE-9", "#FEATURE-9"],
    [
      "https://elsewhere.example.com/go/feature/9",
      "<https://elsewhere.example.com/go/feature/9>",
    ],
  ])("leaves %j typed as it is", async (typed, kept) => {
    server();
    writing();
    await userEvent.keyboard(`See ${typed} first`);
    expect(await written()).toBe(`See ${kept} first`);
  });

  it("leaves a key typed in code as it is", async () => {
    server();
    writing();
    await userEvent.keyboard("See {Control>}e{/Control}#feature-9 first");
    expect(await written()).toBe("See `#feature-9 first`");
  });

  it("writes a Fathom link pasted as the key", async () => {
    server();
    writing();
    await userEvent.keyboard("See ");
    await userEvent.paste(`${origin}/go/hire/3`);
    expect(await written()).toBe("See #HIRE-3");
  });

  it("leaves another link pasted as it is", async () => {
    server();
    writing();
    await userEvent.paste("https://elsewhere.example.com/go/hire/3");
    expect(await written()).toBe("<https://elsewhere.example.com/go/hire/3>");
  });

  // Pasted as a page's words are, with their links and code. The test's browser has no clipboard
  // event, so a plain one stands in.
  const pastedFrom = (content: HTMLElement, html: string) => {
    act(() => {
      (content as HTMLElement & { editor: Editor }).editor.view.pasteHTML(
        html,
        new Event("paste") as ClipboardEvent,
      );
    });
  };

  it("writes a pasted Fathom link that is its own words as the key, and leaves code and named links as they are", async () => {
    server();
    const content = writing();
    const link = `${origin}/go/feature/9`;
    pastedFrom(
      content,
      `<p>See <a href="${link}">${link}</a>, <a href="${link}">the report</a> and <code>${link}</code></p>`,
    );
    expect(await written()).toBe(
      `See #FEATURE-9, [the report](${link}) and \`${link}\``,
    );
  });
});
