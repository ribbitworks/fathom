// SPDX-License-Identifier: Apache-2.0

// Tests for the user's own unpublished changes on the Lists page: kept from Approvers, and marked as
// theirs once rejected.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp, serverAnswers } from "./test-support.tsx";
import {
  approver,
  choice,
  focusRow,
  locations,
  noPeople,
  openPanel,
  panel,
  row,
} from "./test-lists-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("unpublished changes on the Lists page", () => {
  const mine = "Nobody else sees these changes until they're submitted.";
  const draftOf = (more: object = {}) => ({
    action: "changed",
    changed: ["description"],
    live: { description: "" },
    state: "waiting",
    madeBy: "Fictional Editor",
    madeAt: "2026-11-01T10:00:00.000Z",
    ...more,
  });
  const orderOf = (more: object = {}) => ({
    live: ["c2", "c1", "c3", "c4"],
    state: "waiting",
    madeBy: "Fictional Editor",
    madeAt: "2026-11-01T10:00:00.000Z",
    ...more,
  });
  const menuOf = async (name: string) => {
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    await userEvent.click(await screen.findByRole("button", { name }));
    return screen.findByRole("menu");
  };
  const open = async (lists: object[]) => {
    serverAnswers({
      "GET /api/session": approver,
      "GET /api/people": noPeople,
      "GET /api/lists": () => Response.json({ lists }),
    });
    renderApp("/lists/l1");
    await screen.findByRole("heading", { name: "Locations", level: 2 });
  };

  it("keeps one's own unpublished drafts of a list, a choice, and an order from Approvers", async () => {
    await open([
      {
        ...locations,
        draft: draftOf({ unpublished: true, discardable: true }),
        orderDraft: orderOf({ unpublished: true, discardable: true }),
        choices: locations.choices.map((one) =>
          one.id === "c2"
            ? {
                ...one,
                draft: draftOf({ unpublished: true, discardable: true }),
              }
            : one,
        ),
      },
    ]);
    // Each draft's own mark says it is unpublished, with no second mark beside it.
    expect(within(panel()).getAllByText(/, private/).length).toBeGreaterThan(1);
    expect(within(panel()).queryByText("Private")).toBeNull();
    let menu = await menuOf("Drafts of Locations");
    expect(within(menu).getAllByText(mine)).toHaveLength(2);
    // The menu's headings mark the drafts as the table does.
    expect(menu.querySelectorAll('[class*="privateMark"]')).toHaveLength(2);
    expect(
      within(menu).queryByRole("menuitem", { name: "Approve draft…" }),
    ).toBeNull();
    expect(
      within(menu).getByRole("menuitem", { name: "Discard new order" }),
    ).toBeDefined();
    await userEvent.keyboard("{Escape}");
    menu = await menuOf("Actions for Northmere");
    expect(within(menu).getByText(mine)).toBeDefined();
    expect(
      within(menu).queryByRole("menuitem", { name: "Approve draft…" }),
    ).toBeNull();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Draft(?!s of)/ }),
    );
    expect(
      within(await screen.findByRole("menu")).queryByText("Waiting drafts"),
    ).toBeNull();
  });

  it("marks a rejected draft holding one's own private changes with a red dot and the violet ring in its menu", async () => {
    await open([
      {
        ...locations,
        draft: draftOf({
          state: "rejected",
          reason: "Not yet",
          unpublished: true,
        }),
      },
    ]);
    const menu = await menuOf("Drafts of Locations");
    const heading = within(menu).getByText("Rejected").closest("div");
    expect(heading?.querySelectorAll('[class*="draftRejected"]')).toHaveLength(
      1,
    );
    expect(heading?.querySelectorAll('[class*="privateMark"]')).toHaveLength(1);
  });
});

describe("a private change saving on the Lists page", () => {
  // Locations with Harbour, a choice the user added privately and hasn't submitted.
  const withPrivateAdded = () =>
    Response.json({
      lists: [
        {
          ...locations,
          choices: [
            choice("c1", "Harbour", {
              draft: {
                action: "created",
                changed: ["label"],
                live: {},
                state: "waiting",
                madeBy: "Fictional Editor",
                madeAt: "2026-11-01T10:00:00.000Z",
                unpublished: true,
              },
            }),
            ...locations.choices.slice(1),
          ],
        },
      ],
    });

  const hanging = () => new Promise<Response>(() => undefined);
  const marksIn = (element: HTMLElement, tone: string) =>
    element.querySelectorAll(`[class*="${tone}"]`);

  it("keeps a private choice's hollow violet dot, offering no Submit, while a change to it saves", async () => {
    // Given Harbour, added privately, renamed while the save hangs
    await openPanel({
      "GET /api/lists": withPrivateAdded,
      "PUT /api/lists/l1/choices/c1": hanging,
    });
    focusRow("c1");
    await userEvent.keyboard("{Enter}");
    const name = await screen.findByLabelText<HTMLInputElement>("name");
    await waitFor(() => {
      expect(document.activeElement).toBe(name);
    });
    await userEvent.type(name, "side{Enter}");
    await waitFor(() => {
      expect(row("c1").textContent).toContain("Harbourside");
    });

    // Then its dot stays the hollow violet one, and its menu can't submit it yet
    expect(marksIn(row("c1"), "privateMark")).toHaveLength(1);
    expect(marksIn(row("c1"), "draftMark")).toHaveLength(0);
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Harbourside" }),
    );
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).queryByRole("menuitem", { name: "Submit for approval…" }),
    ).toBeNull();
  });

  it("marks a live list reordered with the hollow violet dot", async () => {
    // Given Kestrel Bay, live, moved down while the save hangs
    await openPanel({ "PUT /api/lists/l1/choices/c1/position": hanging });
    focusRow("c1");
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    // Then the list's choices are marked as the user's own, never as waiting
    const choices = () => {
      const cell = screen
        .getAllByRole("gridcell")
        .find(({ textContent }) => textContent.includes("Northmere, "));
      if (cell === undefined) throw new Error("No cell lists the choices");
      return cell;
    };
    await waitFor(() => {
      expect(marksIn(choices(), "privateMark")).toHaveLength(1);
    });
    expect(marksIn(choices(), "draftMark")).toHaveLength(0);
  });
});
