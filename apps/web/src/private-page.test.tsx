// SPDX-License-Identifier: Apache-2.0

// Tests for a page under Mine, with the server's responses simulated: Mine in the sidebar, the
// page's table typed in and saved at once with Undo, and a page nobody may read not found.

import { type PrivateRow, startingEffortConversions } from "@fathom/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { peopleAnswer } from "./test-people-page.tsx";
import { fictionalStream, streamId, streamsAnswer } from "./test-releases.ts";
import {
  dueField,
  followUps,
  maker,
  nameField,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import {
  changesSent,
  detailRow,
  findSidebar,
  fictionalUser,
  recordCell,
  renderApp,
  savedFiles,
  serverAnswers,
} from "./test-support.tsx";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const savedPage = (page: ReturnType<typeof followUps>) => () =>
  Response.json({ page, changeSetId: "40000000-0000-4000-8000-000000000001" });

describe("Mine in the sidebar", () => {
  it("lists the maker's pages before Administration, each after the private ring, then New page", async () => {
    // Given a role that may make private pages
    serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () =>
        Response.json([
          { id: pageId, name: "Follow-ups", position: 0 },
          {
            id: "20000000-0000-4000-8000-000000000002",
            name: "Customer asks",
            position: 1,
          },
        ]),
    });
    renderApp("/help");

    // Then Mine comes before Administration, which this role doesn't see, holding its pages in order and New page
    const sidebar = await findSidebar();
    const groups = within(sidebar).getAllByRole("group");
    expect(groups.map((group) => group.firstChild?.textContent)).toEqual([
      "Plan",
      "Mine",
      "History",
      "Help",
    ]);
    const mine = within(groups[1] as HTMLElement);
    await waitFor(() => {
      expect(mine.getAllByRole("link").map((link) => link.textContent)).toEqual(
        ["Follow-ups", "Customer asks"],
      );
    });
    expect(mine.getByRole("button", { name: "New page" })).toBeDefined();
  });

  it("isn't shown to a role that may not make private pages", async () => {
    // Given a role without the permission
    serverAnswers({ "GET /api/session": () => Response.json(fictionalUser) });
    renderApp("/help");

    // Then the sidebar has no Mine
    const sidebar = await findSidebar();
    expect(within(sidebar).queryByText("Mine")).toBeNull();
  });
});

describe("a Record column on a page", () => {
  it("names the people its rows link to", async () => {
    const page = followUps([
      { ...row("r1", "Check offline conflicts"), linked: { mentor: ["p1"] } },
    ]);
    serverAnswers({
      ...pageAnswers({
        ...page,
        columns: [
          ...page.columns,
          {
            id: "mentor",
            name: "Mentor",
            type: "record",
            listId: null,
            visibility: "general",
            linkedTable: "people",
            multiple: false,
          },
        ],
      }),
      "GET /api/people": peopleAnswer,
    });
    renderApp(`/mine/${pageId}`);
    await waitFor(() => {
      expect(recordCell("r1", "mentor")?.textContent).toBe("Avery Fictional");
    });
  });
});

describe("a Record column on a page linking to Schedules", () => {
  const linkingRow = "50000000-0000-4000-8000-000000000001";

  it("opens a linked schedule from a row's details on Releases", async () => {
    // Given a row linking to a schedule
    const page = followUps([
      {
        ...row(linkingRow, "Check offline conflicts"),
        linked: { plan: [streamId] },
      },
    ]);
    serverAnswers({
      ...pageAnswers({
        ...page,
        columns: [
          ...page.columns,
          {
            id: "plan",
            name: "Fictional Plan",
            type: "record",
            listId: null,
            visibility: "general",
            linkedTable: "schedules",
            multiple: false,
          },
        ],
      }),
      "GET /api/release-streams": streamsAnswer([fictionalStream()]),
    });
    renderApp(`/mine/${pageId}?open=${linkingRow}`);
    const details = await screen.findByRole("region", {
      name: "Check offline conflicts",
    });

    // When the schedule's name is followed
    await userEvent.click(
      await within(detailRow("Fictional Plan", details)).findByRole("button", {
        name: "Fictional Majors",
      }),
    );

    // Then Releases opens
    expect(
      await screen.findByRole("heading", { name: "Releases" }),
    ).toBeDefined();
  });
});

describe("a page's export", () => {
  it("holds its columns alone, with nothing of drafts, named after the page", async () => {
    const files = savedFiles();
    serverAnswers(
      pageAnswers(
        followUps([row("r1", "Check offline conflicts", "2026-12-04")]),
      ),
    );
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    await userEvent.click(screen.getByRole("button", { name: "Export" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "CSV file" }),
    );
    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    const [header, first] = ((await files[0]?.text()) ?? "")
      .replace(/^\uFEFF/u, "")
      .split("\r\n");
    expect(header).toBe("Name,Due");
    expect(first).toBe("Check offline conflicts,2026-12-04");
    expect(files[0]?.name).toMatch(
      /^fathom_follow-ups_fictional-person_\d{4}-\d{2}-\d{2}\.csv$/u,
    );
  });
});

describe("Mine for a role that may not make private pages", () => {
  it("leaves a page's address not found, reading nothing of it", async () => {
    const fetch = serverAnswers({
      "GET /api/session": () => Response.json(fictionalUser),
    });
    renderApp(`/mine/${pageId}`);
    expect(
      await screen.findByText("There is no page at this address."),
    ).toBeDefined();
    expect(
      fetch.mock.calls.filter(([url]) => url.startsWith("/api/private-pages")),
    ).toEqual([]);
  });
});

describe("Mine in the collapsed rail", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("shows each page as its first character after the ring, named in its tip", async () => {
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/help");
    const sidebar = await findSidebar();
    const page = await within(sidebar).findByRole("link", {
      name: "Follow-ups",
    });
    expect(page.textContent).toBe("FFollow-ups");
    expect(
      within(sidebar).getByRole("button", { name: "New page" }).textContent,
    ).toBe("New page");
  });
});

describe("a page under Mine", () => {
  const effortField = "30000000-0000-4000-8000-000000000003";
  const withEffort = (hours?: number) => {
    const page = followUps([
      {
        ...row("r1", "Check offline conflicts"),
        efforts: hours === undefined ? {} : { [effortField]: hours },
      },
    ]);
    return {
      ...page,
      columns: [
        ...page.columns,
        {
          id: effortField,
          name: "Work",
          type: "effort" as const,
          listId: null,
          visibility: "general" as const,
          multiple: false,
        },
      ],
    };
  };

  it("shows its name after the private ring, in the heading and the top bar", async () => {
    serverAnswers(
      pageAnswers(followUps([row("r1", "Check offline conflicts")])),
    );
    renderApp(`/mine/${pageId}`);
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toBe(
      "Private. Nobody else sees this page. Follow-ups",
    );
    await screen.findByRole("grid", { name: "Follow-ups" });
    expect(within(screen.getByRole("banner")).getByText("Mine")).toBeDefined();
  });

  it("saves a changed value at once, with no draft, and undoes it", async () => {
    // Given a page with two rows
    const before = followUps([
      row("r1", "Check offline conflicts"),
      row("r2", "Ask about bulk edits"),
    ]);
    const fetch = serverAnswers({
      ...pageAnswers(before),
      [`PATCH ${pagePath}/rows/r1`]: savedPage(
        followUps([row("r1", "Check offline conflicts", "2026-12-04")]),
      ),
      "POST /api/undo/40000000-0000-4000-8000-000000000001": () =>
        Response.json({ changeSetId: "40000000-0000-4000-8000-000000000002" }),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });

    // When a due date is typed in
    act(() => {
      recordCell("r1", dueField)?.focus();
    });
    await userEvent.keyboard("2026-12-04{Enter}");

    // Then it's saved at once as the row's change
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [`${pagePath}/rows/r1`, { days: { [dueField]: "2026-12-04" } }],
      ]);
    });

    // And Cmd+Z undoes it
    await userEvent.keyboard("{Meta>}z{/Meta}");
    await waitFor(() => {
      expect(changesSent(fetch).at(-1)).toEqual([
        "/api/undo/40000000-0000-4000-8000-000000000001",
        {},
      ]);
    });
  });

  it("shows an Effort column in the unit chosen, saving an amount typed in it as hours", async () => {
    // Given a page with an Effort column, shown in person-days
    const fetch = serverAnswers({
      ...pageAnswers(withEffort(20)),
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
      [`PATCH ${pagePath}/rows/r1`]: savedPage(withEffort(24)),
    });
    renderApp(
      `/mine/${pageId}?units=${encodeURIComponent(
        JSON.stringify({ [effortField]: "person-days" }),
      )}`,
    );
    await screen.findByRole("grid", { name: "Follow-ups" });
    expect(recordCell("r1", effortField)?.textContent).toContain("2.5 PD");

    // When 3 person-days are typed in
    act(() => {
      recordCell("r1", effortField)?.focus();
    });
    await userEvent.keyboard("3{Enter}");

    // Then 24 hours are saved at once
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [`${pagePath}/rows/r1`, { efforts: { [effortField]: 24 } }],
      ]);
    });
  });

  it("says the page couldn't load when the conversions fail to be read, reading them again on Try again", async () => {
    let failing = true;
    serverAnswers({
      ...pageAnswers(withEffort(20)),
      "GET /api/effort-conversions": () =>
        failing
          ? refusal(500, "Down")
          : Response.json(startingEffortConversions),
    });
    renderApp(`/mine/${pageId}`);
    expect(await screen.findByText(/could not load the page/u)).toBeDefined();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("grid", { name: "Follow-ups" });
    expect(recordCell("r1", effortField)?.textContent).toContain("20 h");
  });

  it("reads no conversions for a page with no Effort column", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([row("r1", "Check offline conflicts")])),
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    expect(
      fetch.mock.calls.some(([url]) => url.endsWith("/api/effort-conversions")),
    ).toBe(false);
  });

  it("adds a row typed in the empty row, by its first column", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      [`POST ${pagePath}/rows`]: savedPage(
        followUps([row("r2", "Ask about bulk edits")]),
      ),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.keyboard("Ask about bulk edits{Enter}");
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [
          `${pagePath}/rows`,
          {
            values: {},
            links: {},
            texts: { [nameField]: "Ask about bulk edits" },
            days: { [dueField]: null },
          },
        ],
      ]);
    });
  });

  it("tints no row being typed in, marking it with the violet ring", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.keyboard("Ask about bulk edits{Tab}");
    const newRow = screen.getByRole("row", { name: "New row" });
    expect(newRow.className).not.toMatch(/draftRow|FillingRow/u);
    expect(within(newRow).getByText(/New, not saved yet/u)).toBeDefined();
    expect(newRow.querySelector("[class*=privateMark]")).not.toBeNull();
  });

  const addedRow = {
    values: {},
    links: {},
    texts: { [nameField]: "Ask about bulk edits" },
    days: { [dueField]: null },
  };

  it("adds a row on Tab from its last column", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      [`POST ${pagePath}/rows`]: savedPage(
        followUps([row("r2", "Ask about bulk edits")]),
      ),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.keyboard("Ask about bulk edits{Tab}");
    expect(changesSent(fetch)).toEqual([]);
    await userEvent.keyboard("{Tab}");
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([[`${pagePath}/rows`, addedRow]]);
    });
  });

  it("adds a row typed in when the empty row is left", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      [`POST ${pagePath}/rows`]: savedPage(
        followUps([row("r2", "Ask about bulk edits")]),
      ),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.keyboard("Ask about bulk edits{Tab}");
    await userEvent.click(screen.getByRole("textbox", { name: "Search rows" }));
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([[`${pagePath}/rows`, addedRow]]);
    });
  });

  it("adds pasted rows one after another, and Undo takes back the last alone", async () => {
    // Given a page with no rows, whose server adds each pasted row in turn
    const one = row("r1", "Check offline conflicts");
    const two = row("r2", "Ask about bulk edits");
    let rows: PrivateRow[] = [];
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      [`GET ${pagePath}`]: () => Response.json(followUps(rows)),
      [`POST ${pagePath}/rows`]: () => {
        rows = rows.length === 0 ? [one] : [one, two];
        return savedPage(followUps(rows))();
      },
      "POST /api/undo/40000000-0000-4000-8000-000000000001": () => {
        rows = [one];
        return Response.json({
          changeSetId: "40000000-0000-4000-8000-000000000002",
        });
      },
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });

    // When two rows are pasted into the empty row
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.paste("Check offline conflicts\nAsk about bulk edits");
    await waitFor(() => {
      expect(changesSent(fetch)).toHaveLength(2);
    });

    // Then Cmd+Z undoes the last, keeping the first in view
    await userEvent.keyboard("{Meta>}z{/Meta}");
    await waitFor(() => {
      expect(changesSent(fetch).at(-1)?.[0]).toBe(
        "/api/undo/40000000-0000-4000-8000-000000000001",
      );
    });
    expect(screen.getByText("Check offline conflicts")).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByText("Ask about bulk edits")).toBeNull();
    });
  });

  it("takes back the rows already saved when a later pasted row is refused", async () => {
    const one = row("r1", "Check offline conflicts");
    let added = 0;
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      [`POST ${pagePath}/rows`]: () => {
        added += 1;
        return added === 1
          ? savedPage(followUps([one]))()
          : refusal(500, "Problem");
      },
      [`DELETE ${pagePath}/rows/r1`]: savedPage(followUps([])),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.paste("Check offline conflicts\nAsk about bulk edits");
    await waitFor(() => {
      expect(changesSent(fetch, "DELETE")).toEqual([
        [`${pagePath}/rows/r1`, undefined],
      ]);
    });
  });

  it("names the server's refusal of a later pasted row under that row, adding none", async () => {
    // Given a server adding the first pasted row and refusing the second
    const one = row("r1", "Check offline conflicts");
    let added = 0;
    serverAnswers({
      ...pageAnswers(followUps([])),
      [`POST ${pagePath}/rows`]: () => {
        added += 1;
        return added === 1
          ? savedPage(followUps([one]))()
          : Response.json(
              { worded: true, error: "Too long", field: nameField },
              { status: 400 },
            );
      },
      [`DELETE ${pagePath}/rows/r1`]: savedPage(followUps([])),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });

    // When two rows are pasted into the empty row
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.paste("Check offline conflicts\nAsk about bulk edits");

    // Then the second row names the refusal, and the first names none
    const rowOf = (name: string) =>
      screen
        .getAllByRole("row")
        .find((shown) => shown.textContent.includes(name));
    await waitFor(() => {
      expect(rowOf("Ask about bulk edits")?.textContent).toContain("Too long");
    });
    expect(rowOf("Check offline conflicts")?.textContent).not.toContain(
      "Too long",
    );
  });

  it("removes a row at once from its menu, saying so with Undo", async () => {
    // Given a page with two rows
    const fetch = serverAnswers({
      ...pageAnswers(
        followUps([
          row("r1", "Check offline conflicts"),
          row("r2", "Ask about bulk edits"),
        ]),
      ),
      [`DELETE ${pagePath}/rows/r2`]: savedPage(
        followUps([row("r1", "Check offline conflicts")]),
      ),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });

    // When the second row is removed from its menu
    await userEvent.click(
      screen.getAllByRole("button", {
        name: "Actions for Ask about bulk edits",
      })[0] as HTMLElement,
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove row" }),
    );

    // Then it's removed at once, and a notification says so with Undo
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([[`${pagePath}/rows/r2`, undefined]]);
    });
    const notice = await screen.findByText("Removed Ask about bulk edits.");
    expect(
      within(notice.closest("[role=alert]") ?? document.body).getByRole(
        "button",
        { name: "Undo" },
      ),
    ).toBeDefined();
  });

  it("finds rows by what is typed in its search", async () => {
    serverAnswers(
      pageAnswers(
        followUps([
          row("r1", "Check offline conflicts"),
          row("r2", "Ask about bulk edits"),
        ]),
      ),
    );
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search rows" }),
      "bulk",
    );
    await waitFor(() => {
      expect(screen.queryByText("Check offline conflicts")).toBeNull();
    });
    expect(screen.getByText("Ask about bulk edits")).toBeDefined();
  });

  it("shows its empty row alone while it has no rows, with no line saying so", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp(`/mine/${pageId}`);
    const grid = await screen.findByRole("grid", { name: "Follow-ups" });
    expect(within(grid).queryByText("No rows yet")).toBeNull();
    expect(within(grid).getByRole("row", { name: "New row" })).toBeDefined();
  });

  it("says so when its search finds nothing", async () => {
    serverAnswers(
      pageAnswers(followUps([row("r1", "Check offline conflicts")])),
    );
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search rows" }),
      "nothing like it",
    );
    expect(await screen.findByText("No matching rows")).toBeDefined();
  });

  it("says so when its lists can't be read, and reads them again on Try again", async () => {
    let failing = true;
    serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/lists": () =>
        failing ? refusal(500, "Problem") : Response.json({ lists: [] }),
    });
    renderApp(`/mine/${pageId}`);
    expect(
      await screen.findByText("Fathom could not load the page."),
    ).toBeDefined();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("grid", { name: "Follow-ups" }),
    ).toBeDefined();
  });

  it("says the server can't be reached when the page can't be read", async () => {
    serverAnswers({
      ...pageAnswers(followUps([])),
      [`GET ${pagePath}`]: () => refusal(500, "Problem"),
    });
    renderApp(`/mine/${pageId}`);
    expect(
      await screen.findByText("Fathom could not reach its server."),
    ).toBeDefined();
  });

  it("is not found at an address that names no page", async () => {
    serverAnswers(pageAnswers(followUps([])));
    renderApp("/mine/follow-ups");
    expect(
      await screen.findByText("There is no page at this address."),
    ).toBeDefined();
  });

  it("is not found where the server finds no page the reader may read", async () => {
    serverAnswers({
      "GET /api/session": () => Response.json(maker),
      "GET /api/private-pages": () => Response.json([]),
      [`GET ${pagePath}`]: () => refusal(404, "Not found"),
    });
    renderApp(`/mine/${pageId}`);
    expect(
      await screen.findByText("There is no page at this address."),
    ).toBeDefined();
    expect(screen.queryByRole("grid")).toBeNull();
  });
});
