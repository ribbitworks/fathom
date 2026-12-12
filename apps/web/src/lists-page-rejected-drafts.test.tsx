// SPDX-License-Identifier: Apache-2.0

// Tests for a choice's rejected draft on the Lists page: its reason in its menu, resubmitting it, a
// removal included, and its list's mark under Drafts applied.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp, serverAnswers } from "./test-support.tsx";
import {
  draftedAnswer,
  editor,
  empty,
  focusRow,
  locations,
  regions,
  removal,
  savedAs,
  sent,
  skills,
} from "./test-lists-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a choice's rejected draft on the Lists page", () => {
  it("shows a rejected choice's reason in its menu, and resubmits it", async () => {
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": draftedAnswer,
      "DELETE /api/lists/l1/choices/c1/draft/rejection": savedAs(),
    });
    renderApp("/lists/l1");
    await screen.findByRole("heading", { name: "Locations", level: 2 });
    focusRow("c1");
    await userEvent.keyboard("{ContextMenu}");
    const item = await screen.findByRole("menuitem", {
      name: "Resubmit",
    });
    expect(screen.getByText("Reason: Keep the old name")).toBeDefined();
    await userEvent.click(item);
    await waitFor(() => {
      expect(
        fetch.mock.calls.some(
          ([url, init]) =>
            url.endsWith("/api/lists/l1/choices/c1/draft/rejection") &&
            init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });

  it("resubmits a choice's rejected removal, which it also offers to discard", async () => {
    // Given a choice whose removal was rejected
    const rejectedRemoval = {
      ...locations,
      choices: [
        {
          ...locations.choices[0],
          draft: { ...removal, state: "rejected", reason: "Keep it" },
        },
        ...locations.choices.slice(1),
      ],
    };
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": () =>
        Response.json({ lists: [rejectedRemoval, skills, empty, regions] }),
      "DELETE /api/lists/l1/choices/c1/draft/rejection": savedAs(),
    });
    renderApp("/lists/l1");
    await screen.findByRole("heading", { name: "Locations", level: 2 });

    // When its menu is opened and Resubmit chosen
    focusRow("c1");
    await userEvent.keyboard("{ContextMenu}");
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitem", { name: "Discard draft…" }),
    ).toBeDefined();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Resubmit" }),
    );

    // Then the removal is sent for approval again
    await waitFor(() => {
      expect(
        sent(fetch, "DELETE", "/api/lists/l1/choices/c1/draft/rejection"),
      ).toBe(true);
    });
  });

  it("marks a list's choices under Drafts applied by the drafts it shows, leaving out those rejected back to the user", async () => {
    // Given a choice added and a new order, both rejected back to the user, and another's waiting
    // change to a choice
    const givenBack = {
      state: "rejected",
      reason: "Fictional reason",
      unpublished: true,
      madeBy: "Fictional Editor",
      madeAt: "2026-11-01T10:00:00.000Z",
    };
    const sites = {
      ...locations,
      choices: [
        {
          ...locations.choices[0],
          draft: {
            ...givenBack,
            action: "created",
            changed: ["label", "description", "retired"],
            live: {},
          },
        },
        {
          ...locations.choices[1],
          label: "Northmere Labs",
          draft: {
            state: "waiting",
            madeBy: "Fictional Approver",
            madeAt: "2026-11-01T11:00:00.000Z",
            action: "changed",
            changed: ["label"],
            live: { label: "Northmere" },
          },
        },
        ...locations.choices.slice(2),
      ],
      orderDraft: {
        ...givenBack,
        live: locations.choices.map(({ id }) => id).reverse(),
      },
    };
    serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": () => Response.json({ lists: [sites] }),
    });

    // When the lists are shown with drafts applied
    renderApp("/lists?show=drafts");
    const table = await screen.findByRole("grid", { name: "Lists" });

    // Then the Choices cell is marked as waiting, the rejections taken back
    const cell = (await within(table).findByText(/Northmere Labs/u)).closest(
      "[role=gridcell]",
    );
    expect(cell?.querySelector("[data-tip]")?.getAttribute("data-tip")).toBe(
      "Draft",
    );
  });
});
