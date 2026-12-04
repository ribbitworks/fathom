// SPDX-License-Identifier: Apache-2.0

// Tests for a private page's row open beside its table, with the server's responses simulated: its
// values changed in place and saved at once, the records it links to followed, and its notes.

import type { PrivatePage, PrivateRow } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { peopleAnswer } from "./test-people-page.tsx";
import {
  followUps,
  nameField,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import {
  bodyOf,
  changesSent,
  fictionalFeature,
  planAnswers,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const offlineId = "50000000-0000-4000-8000-000000000001";
const bulkId = "50000000-0000-4000-8000-000000000002";
const offline = "Check offline conflicts";
const bulk = "Ask about bulk edits";

type PrivateColumn = PrivatePage["columns"][number];

const column = (
  id: string,
  name: string,
  more: Partial<PrivateColumn>,
): PrivateColumn => ({
  id,
  name,
  type: "text",
  listId: null,
  visibility: "general",
  multiple: false,
  ...more,
});

// A page of two rows, the first with the values given, in the columns given after Name and Due.
const pageOf = (
  columns: PrivateColumn[] = [],
  values: Partial<PrivateRow> = {},
) => {
  const page = followUps([
    { ...row(offlineId, offline), ...values },
    row(bulkId, bulk),
  ]);
  return { ...page, columns: [...page.columns, ...columns] };
};

const saved = (page: ReturnType<typeof pageOf>) => () =>
  Response.json({ page, changeSetId: "40000000-0000-4000-8000-000000000001" });

const details = (name: string) => screen.findByRole("region", { name });

const show = async (name: string) => {
  await userEvent.click(
    await screen.findByRole("button", { name: `Show details of ${name}` }),
  );
};

describe("a private row's details", () => {
  it("open beside the table with the row's key, and close with focus back on its cell", async () => {
    serverAnswers(pageAnswers(pageOf()));
    renderApp(`/mine/${pageId}`);
    await show(offline);
    const panel = within(await details(offline));
    expect(panel.getByText("#ROW-K001")).toBeDefined();
    expect(
      panel.getAllByRole("term").map(({ textContent }) => textContent),
    ).toEqual(["Name", "Due"]);

    await userEvent.click(panel.getByRole("button", { name: "Close details" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell(offlineId, nameField));
    });
    expect(screen.queryByRole("region", { name: offline })).toBeNull();
  });

  it("save a changed value at once", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(pageOf()),
      [`PATCH ${pagePath}/rows/${offlineId}`]: saved(pageOf()),
    });
    renderApp(`/mine/${pageId}?open=${offlineId}`);
    const panel = within(await details(offline));
    await userEvent.click(panel.getByRole("button", { name: "Change Name" }));
    const name = panel.getByRole("textbox", { name: "Name" });
    await userEvent.clear(name);
    await userEvent.type(name, "Check conflicts{Enter}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", `${pagePath}/rows/${offlineId}`)).toEqual([
        { texts: { [nameField]: "Check conflicts" } },
      ]);
    });
  });

  it("go when the row is removed from their menu, with focus on the next row", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(pageOf()),
      [`DELETE ${pagePath}/rows/${offlineId}`]: saved(
        followUps([row(bulkId, bulk)]),
      ),
    });
    renderApp(`/mine/${pageId}?open=${offlineId}`);
    const panel = within(await details(offline));
    await userEvent.click(
      panel.getByRole("button", { name: `Actions for ${offline}` }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove row" }),
    );
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [`${pagePath}/rows/${offlineId}`, undefined],
      ]);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell(bulkId, nameField));
    });
    expect(screen.queryByRole("region", { name: offline })).toBeNull();
  });

  it.each([
    ["the next name", offlineId, offline, bulkId, bulk],
    ["the name before it at the end", bulkId, bulk, offlineId, offline],
  ])(
    "go when the row is removed on the timeline, with focus on %s",
    async (_where, removedId, removed, leftId, left) => {
      serverAnswers({
        ...pageAnswers(pageOf()),
        [`DELETE ${pagePath}/rows/${removedId}`]: saved(
          followUps([row(leftId, left)]),
        ),
      });
      renderApp(`/mine/${pageId}?open=${removedId}&mode=timeline`);
      const panel = within(await details(removed));
      await userEvent.click(
        await screen.findByRole("button", { name: "Add all 2 rows" }),
      );
      await userEvent.click(
        panel.getByRole("button", { name: `Actions for ${removed}` }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Remove row" }),
      );
      await waitFor(() => {
        expect(document.activeElement?.textContent).toBe(left);
      });
    },
  );

  it.each([
    ["people", "p1", "Avery Fictional", "/people"],
    ["features", "f1", "Offline Sync", "/features"],
  ] as const)(
    "open a record they link to on %s",
    async (linkedTable, id, name, pathname) => {
      serverAnswers({
        ...planAnswers([fictionalFeature({ id: "f1", name: "Offline Sync" })]),
        ...pageAnswers(
          pageOf([column("link", "Link", { type: "record", linkedTable })], {
            linked: { link: [id] },
          }),
        ),
        "GET /api/people": peopleAnswer,
      });
      const history = renderApp(`/mine/${pageId}?open=${offlineId}`);
      const panel = within(await details(offline));
      await userEvent.click(await panel.findByRole("button", { name }));
      await waitFor(() => {
        expect(history.location.pathname).toBe(pathname);
      });
    },
  );

  describe("with a note open", () => {
    const withNote = pageOf([column("notes", "Notes", { type: "note" })], {
      notes: { notes: "Fictional note" },
    });
    const openNote = async () => {
      renderApp(`/mine/${pageId}?open=${offlineId}`);
      const panel = within(await details(offline));
      await userEvent.click(panel.getByRole("button", { name: "Open Notes" }));
      await details(`Notes for ${offline}`);
      return panel;
    };
    const changeNote = async () => {
      await userEvent.click(screen.getByRole("radio", { name: "Editor" }));
      await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    };
    const remove = async (panel: Awaited<ReturnType<typeof openNote>>) => {
      await userEvent.click(
        panel.getByRole("button", { name: `Actions for ${offline}` }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Remove row" }),
      );
    };
    const answers = () =>
      serverAnswers({
        ...pageAnswers(withNote),
        [`DELETE ${pagePath}/rows/${offlineId}`]: saved(
          followUps([row(bulkId, bulk)]),
        ),
      });

    it("ask before a changed note is given up for another row", async () => {
      answers();
      await openNote();
      await changeNote();
      await show(bulk);
      await userEvent.click(
        await screen.findByRole("button", { name: "Discard" }),
      );
      expect(await details(bulk)).toBeDefined();
    });

    it("close the note with the row removed", async () => {
      answers();
      await remove(await openNote());
      await waitFor(() => {
        expect(
          screen.queryAllByRole("region", { name: /Check offline/u }),
        ).toEqual([]);
      });
    });

    it("ask before a row is removed with its note changed", async () => {
      const fetch = answers();
      const panel = await openNote();
      await changeNote();
      await remove(panel);
      await userEvent.click(
        await screen.findByRole("button", { name: "Keep writing" }),
      );
      await waitFor(() => {
        expect(document.activeElement).toBe(
          panel.getByRole("button", { name: `Actions for ${offline}` }),
        );
      });
      await remove(panel);
      const discard = await screen.findByRole("button", { name: "Discard" });
      expect(changesSent(fetch)).toEqual([]);
      await userEvent.click(discard);
      await waitFor(() => {
        expect(changesSent(fetch)).toEqual([
          [`${pagePath}/rows/${offlineId}`, undefined],
        ]);
      });
      await waitFor(() => {
        expect(document.activeElement).toBe(recordCell(bulkId, nameField));
      });
    });
  });
});
