// SPDX-License-Identifier: Apache-2.0

// Tests for publishing one's own drafts from the Lists page.

import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noDrafts } from "./drafts.ts";
import { editor, listsGrid, locations } from "./test-lists-page.tsx";
import {
  bodyOf,
  renderApp,
  rowActions,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("publishing from the Lists page", () => {
  it("publishes a list's unpublished draft from its row", async () => {
    // Given the user's own unpublished change to a list
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": () =>
        Response.json({
          lists: [
            {
              ...locations,
              draft: {
                action: "changed",
                changed: ["name"],
                live: { name: "Sites" },
                state: "waiting",
                unpublished: true,
                discardable: true,
                madeBy: "Fictional Editor",
                madeAt: "2026-11-01T10:00:00.000Z",
              },
            },
          ],
        }),
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            {
              subject: "the list Locations",
              action: "changed",
              key: "list l1",
              linked: [],
            },
          ],
        }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });
    renderApp("/lists");
    await listsGrid();

    // When Submit for approval… is chosen in its row's menu
    await userEvent.click(rowActions("Locations"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Submit for approval…" }),
    );

    // Then it alone is published
    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([
      { drafts: { ...noDrafts(), lists: ["l1"] } },
    ]);
  });
});
