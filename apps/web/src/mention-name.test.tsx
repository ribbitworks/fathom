// SPDX-License-Identifier: Apache-2.0

// Tests for mentions in a message as it reads: each shown as the account's current name while it
// reads the discussion, plain once it doesn't, never by the link's own words, every mention in a
// discussion named in one request, and none in a note.

import { mentionMarkdown } from "@fathom/shared";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoteView } from "./note-view.tsx";
import { inFathom } from "./test-record-names.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const subject = {
  kind: "feature",
  id: "00000000-0000-4000-8000-000000000009",
} as const;

// The server, naming the accounts that read the discussion and one that no longer does.
function serverAccounts() {
  const fetch = vi.fn((_url: string, init?: RequestInit) => {
    const { accounts } = JSON.parse(init?.body as string) as {
      accounts: string[];
    };
    const known: Record<string, { name: string; reads: boolean }> = {
      reader: { name: "Fictional Feature Lead", reads: true },
      former: { name: "Fictional Team Member", reads: false },
    };
    return Promise.resolve(
      Response.json({
        accounts: accounts.flatMap((id) => {
          // The accounts are the test's own.
          // eslint-disable-next-line security/detect-object-injection
          const named = known[id];
          return named === undefined ? [] : [{ id, ...named }];
        }),
      }),
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const messages = (notes: string[]) =>
  inFathom(
    notes.map((note) => (
      <NoteView key={note} note={note} mentionsOf={subject} />
    )),
    "p",
  );

describe("mentions in a message", () => {
  it("shows an account that reads the discussion by its current name, not the link's words", async () => {
    serverAccounts();
    await messages([
      `${mentionMarkdown("reader", "Someone Else")} can you look?`,
    ]);
    const shown = await screen.findByText("@Fictional Feature Lead");
    expect(shown.closest("p")?.textContent).toBe(
      "@Fictional Feature Lead can you look?",
    );
    expect(shown.className).toMatch(/mention/u);
    expect(screen.queryByText(/Someone Else/u)).toBeNull();
    expect(document.querySelectorAll("a")).toHaveLength(0);
  });

  it("shows one that no longer reads it plainly, and one the server doesn't name as an account", async () => {
    serverAccounts();
    await messages([
      `${mentionMarkdown("former", "Former")} and ${mentionMarkdown("nobody", "Fictional Forged Name")}`,
    ]);
    const plain = await screen.findByText("@Fictional Team Member");
    expect(plain.className).toBe("");
    expect(await screen.findByText("an account")).toBeDefined();
    expect(screen.queryByText(/Forged/u)).toBeNull();
  });

  it("names every mention in a discussion in one request", async () => {
    const fetch = serverAccounts();
    await messages([
      mentionMarkdown("reader", "A"),
      `${mentionMarkdown("former", "B")} ${mentionMarkdown("reader", "A")}`,
    ]);
    await screen.findAllByText("@Fictional Feature Lead");
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1);
    });
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
      [
        "/api/accounts/named",
        JSON.stringify({ ...subject, accounts: ["reader", "former"] }),
      ],
    ]);
  });

  it("shows a mention as an account when the names can't be had", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );
    await messages([mentionMarkdown("reader", "Fictional Forged Name")]);
    expect(await screen.findByText("an account")).toBeDefined();
  });

  it("names each discussion's mentions apart, however many discussions show", async () => {
    const fetch = serverAccounts();
    const discussions = Array.from({ length: 22 }, (_, index) => ({
      kind: "feature" as const,
      id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    }));
    await inFathom(
      discussions.map((discussion) => (
        <NoteView
          key={discussion.id}
          note={mentionMarkdown("reader", "A")}
          mentionsOf={discussion}
        />
      )),
      "p",
    );
    await waitFor(() => {
      expect(screen.getAllByText("@Fictional Feature Lead")).toHaveLength(22);
    });
    expect(
      fetch.mock.calls.map(
        ([, init]) => (JSON.parse(init?.body as string) as { id: string }).id,
      ),
    ).toEqual(discussions.map(({ id }) => id));
  });

  it("leaves a mention's link out of a note, with its words", async () => {
    const fetch = serverAccounts();
    await inFathom(
      <NoteView note={mentionMarkdown("reader", "Someone")} />,
      "p",
    );
    expect(screen.getByText("@Someone").getAttribute("href")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
