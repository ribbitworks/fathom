// SPDX-License-Identifier: Apache-2.0

// Tests for a private page's saved views, the view it opens on and recording its exports, with the
// server's responses simulated.

import { type PrivatePage, privateViewTable } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dueField,
  followUps,
  nameField,
  pageAnswers,
  pageId,
  row,
} from "./test-private-pages.ts";
import {
  bodyOf,
  findSidebar,
  renderApp,
  savedFiles,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const table = privateViewTable(pageId);
const viewsPath = `/api/views/${table}`;
const viewId = "50000000-0000-4000-8000-000000000001";

const page = followUps([
  row("r1", "Check offline conflicts", "2026-12-04"),
  row("r2", "Ask about bulk edits"),
]);

const answers = (more: Parameters<typeof serverAnswers>[0] = {}) =>
  serverAnswers({
    ...pageAnswers(page),
    [`GET ${viewsPath}`]: () => Response.json([]),
    [`PUT /api/last-views/${table}`]: () => new Response(null, { status: 204 }),
    ...more,
  });

const searchBox = () =>
  screen.findByRole<HTMLInputElement>("textbox", { name: /^Search/u });

describe("a private page's views", () => {
  it("saves one under a name, for its maker alone, and applies it", async () => {
    // Given the page, searched
    const saved = {
      id: viewId,
      name: "Bulk asks",
      scope: "personal",
      definition: { search: "bulk" },
      canChange: true,
      canShare: false,
    };
    let views: object[] = [];
    const fetch = answers({
      [`GET ${viewsPath}`]: () => Response.json(views),
      [`POST ${viewsPath}`]: () => {
        views = [saved];
        return Response.json(
          { view: saved, changeSetId: viewId },
          { status: 201 },
        );
      },
    });
    const history = renderApp(`/mine/${pageId}?search=bulk`);

    // When the view is saved
    await userEvent.click(
      await screen.findByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Save view…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    await userEvent.keyboard("Bulk asks{Enter}");

    // Then it is sent as a personal one, and applied
    await waitFor(() => {
      expect(history.location.search).toContain(viewId);
    });
    expect(bodyOf(fetch, "POST", viewsPath)).toEqual([
      { name: "Bulk asks", scope: "personal", definition: { search: "bulk" } },
    ]);
  });

  it("updates one with what the page shows, keeping no day", async () => {
    // Given the page on a saved view, searched for something else
    const saved = {
      id: viewId,
      name: "Bulk asks",
      scope: "personal",
      definition: { search: "bulk" },
      canChange: true,
      canShare: false,
    };
    const fetch = answers({
      [`GET ${viewsPath}`]: () => Response.json([saved]),
      [`PUT ${viewsPath}/${viewId}`]: () =>
        Response.json({
          view: { ...saved, definition: { search: "offline" } },
          changeSetId: viewId,
        }),
    });
    renderApp(`/mine/${pageId}?view=${viewId}&search=offline`);

    // When the view is updated
    await userEvent.click(
      await screen.findByRole("button", { name: "Views: Bulk asks, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Update view" }),
    );

    // Then it is sent with the search shown, and no day
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${viewsPath}/${viewId}`)).toEqual([
        { definition: { search: "offline" } },
      ]);
    });
  });

  it("opens from the menu on the view it last showed", async () => {
    answers({
      "GET /api/last-views": () =>
        Response.json({ [table]: { table, definition: { search: "bulk" } } }),
    });
    renderApp("/help");
    await userEvent.click(
      await within(await findSidebar()).findByRole("link", {
        name: "Follow-ups",
      }),
    );
    expect((await searchBox()).value).toBe("bulk");
  });

  it("isn't found at an address naming no page, reading no view", async () => {
    answers();
    renderApp("/mine/nothing");
    expect(
      await screen.findByText("There is no page at this address."),
    ).toBeDefined();
  });

  it("leaves out of a view a column the page no longer has", async () => {
    const fetch = answers();
    renderApp(
      `/mine/${pageId}?search=bulk&sort=["-${dueField}","${viewId}","${nameField}"]`,
    );
    await searchBox();
    await waitFor(
      () => {
        expect(bodyOf(fetch, "PUT", `/api/last-views/${table}`)).toEqual([
          {
            table,
            definition: {
              search: "bulk",
              sort: [`-${dueField}`, nameField],
            },
          },
        ]);
      },
      { timeout: 3000 },
    );
  });
});

describe("exporting a private page with Confidential data", () => {
  const classed: PrivatePage = {
    ...page,
    columns: page.columns.map((column) =>
      column.id === dueField
        ? { ...column, visibility: "confidential" }
        : column,
    ),
  };

  it("asks first, then has the export recorded", async () => {
    const files = savedFiles();
    const fetch = answers({
      ...pageAnswers(classed),
      "POST /api/exports": () => Response.json({ recorded: true }),
    });
    renderApp(`/mine/${pageId}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "Export" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "CSV file" }),
    );
    const question = await screen.findByRole("dialog", {
      name: "Export Confidential data?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Export" }),
    );
    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    expect(bodyOf(fetch, "POST", "/api/exports")).toEqual([
      { table, columns: [nameField, dueField], details: [] },
    ]);
  });
});
