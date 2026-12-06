// SPDX-License-Identifier: Apache-2.0

// Tests for keys in a note as it reads: each shown as its key and its record's name, linked to the
// record, to a reader shown it, and as its kind alone to one who isn't; links to records; and
// every key on a page named in one request.

import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoteView } from "./note-view.tsx";
import {
  inFathom,
  keysSent,
  knownKey,
  knownRecord,
  linksDrawn as links,
  serverNames,
} from "./test-record-names.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const origin = window.location.origin;

const viewInFathom = (notes: string[], namesKeys?: boolean) =>
  inFathom(
    notes.map((note) => (
      <NoteView key={note} note={note} namesKeys={namesKeys} />
    )),
    "p",
  );

describe("keys in a note", () => {
  it("shows a key as the key and its record's name, linked to the record", async () => {
    serverNames();
    await viewInFathom(["Ships with #FEATURE-9."]);
    const link = await screen.findByRole("link", {
      name: "#FEATURE-9 Fictional Offline Sync",
    });
    expect(link.getAttribute("href")).toBe("/go/feature/9");
    expect(link.getAttribute("target")).toBeNull();
    expect(link.closest("p")?.textContent).toBe(
      "Ships with #FEATURE-9 Fictional Offline Sync.",
    );
  });

  it("shows a record the reader isn't shown as its kind alone, not a link", async () => {
    serverNames();
    await viewInFathom(["Waiting on #HIRE-3"]);
    expect(await screen.findByText("a planned hire")).toBeDefined();
    expect(screen.queryByText("#HIRE-3")).toBeNull();
    expect(links()).toEqual([]);
  });

  it("shows the key as typed until its name comes, and if it never does", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );
    await viewInFathom(["See #FEATURE-9"]);
    expect(screen.getByText("#FEATURE-9")).toBeDefined();
    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    expect(screen.getByText("#FEATURE-9")).toBeDefined();
    expect(links()).toEqual([]);
  });

  it("names every key in every note on the page in one request", async () => {
    const fetch = serverNames();
    await viewInFathom([
      "#FEATURE-9 and #RELEASE-4",
      "Also #FEATURE-9, and #PAGE-4X9T",
    ]);
    await screen.findByRole("link", {
      name: "#PAGE-4X9T Fictional reading list",
    });
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
      [
        "/api/records/named",
        JSON.stringify({ keys: ["FEATURE-9", "RELEASE-4", "PAGE-4X9T"] }),
      ],
    ]);
  });

  it("leaves a key in code, or in a link's words, as typed", async () => {
    const fetch = serverNames();
    await viewInFathom([
      `\`#FEATURE-9\` and [#FEATURE-9](https://example.com/) and ${knownKey}\n\n    #RELEASE-4`,
    ]);
    await screen.findByRole("link", { name: knownRecord });
    expect(screen.getAllByText("#FEATURE-9")).toHaveLength(2);
    expect(screen.getByText("#RELEASE-4")).toBeDefined();
    expect(keysSent(fetch)).toEqual(["PAGE-4X9T"]);
  });

  it("leaves keys as typed where keys aren't looked up", async () => {
    const fetch = serverNames();
    await inFathom(
      <>
        <NoteView
          note={`#FEATURE-9 and ${origin}/go/feature/9`}
          namesKeys={false}
        />
        <NoteView note={knownKey} />
      </>,
      "p",
    );
    await screen.findByRole("link", { name: knownRecord });
    expect(screen.getByText(/#FEATURE-9 and/u)).toBeDefined();
    expect(keysSent(fetch)).toEqual(["PAGE-4X9T"]);
  });
});

describe("links to records in a note", () => {
  it("shows a link that only repeats its address as the key and its record's name", async () => {
    serverNames();
    await viewInFathom([`Open ${origin}/go/feature/9 first`]);
    expect(
      await screen.findByRole("link", {
        name: "#FEATURE-9 Fictional Offline Sync",
      }),
    ).toBeDefined();
    expect(links()).toEqual([
      ["#FEATURE-9 Fictional Offline Sync", "/go/feature/9", null],
    ]);
  });

  it("keeps a link's own words, opening the record in the same tab without asking its name", async () => {
    const fetch = serverNames();
    await viewInFathom([`[the sync work](${origin}/go/FEATURE-9) ${knownKey}`]);
    await screen.findByRole("link", { name: knownRecord });
    expect(links()[0]).toEqual(["the sync work", "/go/feature/9", null]);
    expect(keysSent(fetch)).toEqual(["PAGE-4X9T"]);
  });

  it("opens a link to another site, or one with more than a record's address, as before", async () => {
    const fetch = serverNames();
    await viewInFathom([
      `[site](https://example.com/go/feature/9) [board](${origin}/go/feature/9?view=board) ${knownKey}`,
    ]);
    await screen.findByRole("link", { name: knownRecord });
    expect(links().slice(0, 2)).toEqual([
      ["site", "https://example.com/go/feature/9", "_blank"],
      ["board", `${origin}/go/feature/9?view=board`, "_blank"],
    ]);
    expect(keysSent(fetch)).toEqual(["PAGE-4X9T"]);
  });
});
