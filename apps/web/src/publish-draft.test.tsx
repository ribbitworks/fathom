// SPDX-License-Identifier: Apache-2.0

// Tests for publishing the user's own draft from a record's menu, with the changes it goes with, on
// the shared table, with a made-up kind of record, gadgets.

import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noDrafts } from "./drafts.ts";
import { PublishDraftProvider } from "./publish-draft.tsx";
import { RecordGrid } from "./record-grid.tsx";
import { emptyView } from "./table-view.ts";
import {
  bodyOf,
  noop,
  rowActions,
  serverAnswers,
  testTheme,
  waiting,
} from "./test-support.tsx";
import { type Gadget, actions, gadget, gadgetTable } from "./test-gadgets.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const unpublished = {
  ...waiting,
  action: "changed" as const,
  changed: ["code"],
  live: { code: "OLD", values: {}, links: {} },
  unpublished: true,
  discardable: true,
};

// The user's own change to a gadget, as the server lists it, by the key of its draft.
const change = (id: string, linked: string[] = []) => ({
  subject: `the gadget ${id}`,
  action: "changed" as const,
  key: `list ${id}`,
  linked,
});

function renderPublishing(gadgets: Gadget[], publishes = true) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MantineProvider theme={testTheme}>
        <Notifications />
        <PublishDraftProvider publishes={publishes}>
          <RecordGrid
            records={gadgets}
            table={gadgetTable()}
            fields={[]}
            order={[]}
            lists={[]}
            canEdit
            canEditColumns={false}
            view={emptyView}
            onView={noop}
            actions={actions()}
          />
        </PublishDraftProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const publishFromMenu = async () => {
  await userEvent.click(rowActions("Gadget g1"));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Submit for approval…" }),
  );
};

const published = { drafts: { ...noDrafts(), lists: ["g1"] } };

describe("publishing a draft from its record's menu", () => {
  it("offers it before Discard private change, for the user's own private draft, headed by what it does", async () => {
    renderPublishing([gadget("g1", { draft: unpublished })]);

    await userEvent.click(rowActions("Gadget g1"));

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Draft: changed")).toBeDefined();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Submit for approval…",
      "Discard private change",
      "Remove gadget",
    ]);
  });

  it("isn't offered to a user who makes no drafts to publish", async () => {
    renderPublishing([gadget("g1", { draft: unpublished })], false);

    await userEvent.click(rowActions("Gadget g1"));
    await screen.findByRole("menuitem", { name: "Discard private change" });

    expect(
      screen.queryByRole("menuitem", { name: "Submit for approval…" }),
    ).toBeNull();
  });

  it("publishes at once a draft that goes alone, saying so without Undo", async () => {
    // Given the user's draft, which goes with none of their other changes
    const fetch = serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({ changes: [change("g1"), change("g2")] }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);

    // When it is published from its menu
    await publishFromMenu();

    // Then it alone is sent, with no question asked, and the notification says so
    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([
      published,
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("asks which value to keep in place of its own question, putting focus back on its row once cancelled", async () => {
    // Given the user's draft, which goes with another of their changes, and someone else's change
    // to the same value since
    serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({ changes: [change("g1", ["list g2"]), change("g2")] }),
      "POST /api/unpublished/publish": () =>
        Response.json(
          {
            worded: true,
            error: "Someone else changed some of these since",
            going: ["list g1", "list g2"],
            conflicts: [
              {
                recordType: "list",
                recordId: "g1",
                subject: "the gadget g1",
                field: "code",
                mine: { field: "code", oldValue: "OLD", newValue: "MINE" },
                theirs: { field: "code", oldValue: "OLD", newValue: "THEIRS" },
                state: "waiting",
                by: "Fictional Other",
                token: "t1",
              },
            ],
          },
          { status: 409 },
        ),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);
    await publishFromMenu();
    const along = await screen.findByRole("dialog", {
      name: "Submit 2 changes?",
    });

    // When it is published, and someone else changed a value since
    await userEvent.click(
      within(along).getByRole("button", { name: "Submit" }),
    );

    // Then the question about the value takes the first one's place
    await screen.findByText(/^Fictional Other also changed the gadget g1/);
    await waitFor(() => {
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
    });

    // And once cancelled, nothing is open, and focus is back on the row
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g1-/);
    });
  });

  it("asks first when other changes go with it, naming them, then publishes them together", async () => {
    // Given the user's draft, which uses another of their changes, which uses a third
    const fetch = serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            change("g1", ["list g2"]),
            change("g2", ["list g3"]),
            change("g3"),
            change("g4"),
          ],
        }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 3, left: 0 }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);

    // When it is published from its menu
    await publishFromMenu();

    // Then the question names it, then the changes going with it
    const dialog = await screen.findByRole("dialog", {
      name: "Submit 3 changes?",
    });
    expect(
      [...dialog.querySelectorAll("li, p")].map((item) => item.textContent),
    ).toEqual([
      "Changed the gadget g1",
      "Also submits the changes it goes with:",
      "Changed the gadget g2",
      "Changed the gadget g3",
    ]);
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([]);

    // And when it is answered, they are published together
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit" }),
    );
    expect(await screen.findByText("Submitted 3 changes.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([
      published,
    ]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g1-/);
    });
  });

  it("leaves focus off the table behind its question when the server refuses", async () => {
    serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({ changes: [change("g1", ["list g2"]), change("g2")] }),
      "POST /api/unpublished/publish": () => {
        // A browser takes focus off a button once it is busy.
        (document.activeElement as HTMLElement).blur();
        return Response.json(
          { worded: true, error: "No longer fits" },
          { status: 409 },
        );
      },
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);
    await publishFromMenu();
    const dialog = await screen.findByRole("dialog", {
      name: "Submit 2 changes?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit" }),
    );
    expect(await screen.findByText("No longer fits")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.activeElement?.id).not.toMatch(/^cell-g1-/);
  });

  it("puts focus back on the row's cell once it publishes at once", async () => {
    serverAnswers({
      "GET /api/unpublished": () => Response.json({ changes: [change("g1")] }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);

    await publishFromMenu();

    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g1-/);
    });
  });

  it("puts focus back on the row's cell once the question is cancelled, wherever focus was as it opened", async () => {
    // Given the changes load only once focus has gone elsewhere, as the closing menu hands it to
    // the row's ⋯ on a slow connection
    let answer: (response: Response) => void = () => undefined;
    serverAnswers({
      "GET /api/unpublished": () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);
    await publishFromMenu();
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g1-/);
    });
    rowActions("Gadget g1").focus();
    answer(
      Response.json({ changes: [change("g1", ["list g2"]), change("g2")] }),
    );
    const dialog = await screen.findByRole("dialog");

    // When the question is cancelled
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    // Then focus is back on the row's cell
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g1-/);
    });
  });

  it("puts focus on the next row published from, not the row of a question cancelled before", async () => {
    // Given a question for g1 cancelled, and g2's draft going alone
    serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({
          changes: [change("g1", ["list g3"]), change("g2"), change("g3")],
        }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });
    renderPublishing([
      gadget("g1", { draft: unpublished }),
      gadget("g2", { draft: unpublished }),
    ]);
    await publishFromMenu();
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    // When g2's draft is published from its row
    await userEvent.click(rowActions("Gadget g2"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Submit for approval…" }),
    );

    // Then focus is on g2's cell
    expect(await screen.findByText("Submitted 1 change.")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/^cell-g2-/);
    });
  });

  it("publishes nothing when the question is cancelled", async () => {
    const fetch = serverAnswers({
      "GET /api/unpublished": () =>
        Response.json({ changes: [change("g1", ["list g2"]), change("g2")] }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);
    await publishFromMenu();
    const dialog = await screen.findByRole("dialog", {
      name: "Submit 2 changes?",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([]);
  });

  it.each([
    [7, "and 1 other"],
    [8, "and 2 others"],
  ])(
    "names five of the changes going with it, then counts the rest, when %i go",
    async (going, rest) => {
      const others = Array.from({ length: going - 1 }, (_, index) =>
        change(`o${String(index)}`),
      );
      serverAnswers({
        "GET /api/unpublished": () =>
          Response.json({
            changes: [
              change(
                "g1",
                others.map(({ key }) => key),
              ),
              ...others,
            ],
          }),
      });
      renderPublishing([gadget("g1", { draft: unpublished })]);

      await publishFromMenu();

      const [, alongList] = within(
        await screen.findByRole("dialog"),
      ).getAllByRole("list") as [HTMLElement, HTMLElement];
      expect([
        within(alongList).getAllByRole("listitem").length,
        screen.getByText(rest).textContent,
      ]).toEqual([5, rest]);
    },
  );

  it("says so when the changes to publish can't be read", async () => {
    serverAnswers({
      "GET /api/unpublished": () => new Response(null, { status: 500 }),
    });
    renderPublishing([gadget("g1", { draft: unpublished })]);

    await publishFromMenu();

    expect(
      await screen.findByText("Fathom could not submit the changes."),
    ).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
