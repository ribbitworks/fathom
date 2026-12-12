// SPDX-License-Identifier: Apache-2.0

// Tests for publishing one's own drafts from the Lists page, from a row, a list's Drafts menu or a
// choice's menu.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noDrafts } from "./drafts.ts";
import {
  editor,
  listMenu,
  listsGrid,
  locations,
  waiting,
} from "./test-lists-page.tsx";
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

  it("submits a new order rejected back to its maker from the list's Drafts menu", async () => {
    // Given the user's own new order of Locations, rejected back to them
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": () =>
        Response.json({
          lists: [
            {
              ...locations,
              orderDraft: {
                ...waiting,
                state: "rejected",
                reason: "Fictional reason",
                unpublished: true,
                live: locations.choices.map(({ id }) => id).reverse(),
              },
            },
          ],
        }),
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            {
              subject: "the new order for Locations",
              action: "changed",
              reason: "Fictional reason",
              key: "choice-order l1",
              linked: [],
            },
          ],
        }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });
    renderApp("/lists/l1");

    // When Submit for approval… is chosen in its Drafts menu, which offers no Resubmit
    const menu = await listMenu("Locations");
    expect(
      within(menu).queryByRole("menuitem", { name: "Resubmit" }),
    ).toBeNull();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Submit for approval…" }),
    );

    // Then the new order alone is submitted
    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([
      { drafts: { ...noDrafts(), orders: ["l1"] } },
    ]);
  });

  it("turns Submit off in a list's Drafts menu and a choice's menu while another's waiting draft holds them, saying whose", async () => {
    // Given the user's own changes to a list, its order and a choice, each held by another
    // account's waiting draft
    const own = {
      ...waiting,
      action: "changed",
      changed: ["name"],
      unpublished: true,
    };
    const heldBy = {
      names: ["Ana Brandt"],
      submittedAt: "2026-12-11T10:00:00Z",
    };
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/lists": () =>
        Response.json({
          lists: [
            {
              ...locations,
              draft: { ...own, live: { name: "Sites" } },
              orderDraft: {
                ...waiting,
                unpublished: true,
                live: locations.choices.map(({ id }) => id).reverse(),
              },
              choices: [
                {
                  ...locations.choices[0],
                  draft: {
                    ...own,
                    changed: ["label"],
                    live: { label: "Kestrel Point" },
                  },
                },
                ...locations.choices.slice(1),
              ],
            },
          ],
        }),
      "GET /api/unpublished": () =>
        Response.json({
          changes: ["list l1", "choice-order l1", "list-item c1"].map(
            (key) => ({
              subject: key,
              action: "changed",
              key,
              linked: [],
              heldBy,
            }),
          ),
        }),
    });
    renderApp("/lists/l1");
    const why = "Ana Brandt's draft is waiting.";
    const turnedOff = (item: HTMLElement) => [
      item.getAttribute("aria-disabled"),
      document.getElementById(item.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ];

    // Then each Submit for approval… in its Drafts menu is turned off, saying why under it
    const menu = await listMenu("Locations");
    await waitFor(() => {
      expect(
        within(menu)
          .getAllByRole("menuitem", { name: "Submit for approval…" })
          .map(turnedOff),
      ).toEqual([
        ["true", why],
        ["true", why],
      ]);
    });
    await userEvent.keyboard("{Escape}");

    // And so is the choice's, which submits nothing when chosen
    await userEvent.click(
      await screen.findByRole("button", { name: "Actions for Kestrel Bay" }),
    );
    const submit = await screen.findByRole("menuitem", {
      name: "Submit for approval…",
    });
    expect(turnedOff(submit)).toEqual(["true", why]);
    await userEvent.click(submit);
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([]);
  });
});
