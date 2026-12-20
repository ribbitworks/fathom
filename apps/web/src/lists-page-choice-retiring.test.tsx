// SPDX-License-Identifier: Apache-2.0

// Tests for retiring and restoring a list's choices on the Lists page, from the keyboard and menus.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, recordDraft, undone } from "./test-support.tsx";
import {
  choice,
  locations,
  skills,
  empty,
  regions,
  s1,
  savedAs,
  openPanel,
  panel,
  row,
  focusRow,
  undoLast,
} from "./test-lists-page.tsx";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const addingNorthmere = () =>
  Response.json({
    lists: [
      {
        ...locations,
        choices: locations.choices.map((one) =>
          one.id === "c2"
            ? {
                ...one,
                draft: recordDraft({
                  action: "created",
                  changed: ["label", "description", "retired"],
                }),
              }
            : one,
        ),
      },
      skills,
      empty,
      regions,
    ],
  });

describe("retiring and restoring choices", () => {
  it("retires a choice with R, selects the next, and undoes it in place", async () => {
    const { fetch } = await openPanel({
      "PUT /api/lists/l1/choices/c2/retired": savedAs(),
    });
    focusRow("c2");
    await userEvent.keyboard("r");
    expect(
      await screen.findByText("Drafted retiring Northmere."),
    ).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(row("c3"));
    });
    await undoLast();
    await waitFor(() => {
      expect(undone(fetch)).toEqual([s1]);
    });
    expect(bodyOf(fetch, "PUT", "/api/lists/l1/choices/c2/retired")).toEqual([
      { retired: true },
    ]);
    await waitFor(() => {
      expect(document.activeElement).toBe(row("c2"));
    });
  });

  it("restores a retired choice from its menu, and undoes it", async () => {
    const { fetch } = await openPanel({
      "PUT /api/lists/l1/choices/c4/retired": savedAs(),
    });
    await userEvent.click(
      within(panel()).getByRole("button", { name: "Show retired (1)" }),
    );
    focusRow("c4");
    await userEvent.keyboard("{ContextMenu}");
    const restore = await screen.findByRole("menuitem", { name: /^Restore/ });
    expect(screen.queryByRole("menuitem", { name: "Move up" })).toBeNull();
    await userEvent.click(restore);
    expect(
      await screen.findByText("Drafted restoring Old Mill."),
    ).toBeDefined();
    expect(
      within(within(panel()).getByRole("grid", { name: "Retired" })).getByText(
        "Old Mill",
      ),
    ).toBeDefined();
    await undoLast();
    await waitFor(() => {
      expect(undone(fetch)).toEqual([s1]);
    });
    expect(bodyOf(fetch, "PUT", "/api/lists/l1/choices/c4/retired")).toEqual([
      { retired: false },
    ]);
  });

  it("keeps a choice drafted to be restored among the retired beside live, with no moves", async () => {
    const restoring = {
      ...locations,
      choices: [
        ...locations.choices.filter((one) => one.id !== "c4"),
        choice("c4", "Old Mill", {
          retired: false,
          draft: recordDraft({ changed: ["retired"], live: { retired: true } }),
        }),
      ],
    };
    const { fetch } = await openPanel({
      "GET /api/lists": () =>
        Response.json({ lists: [restoring, skills, empty, regions] }),
    });
    await userEvent.click(
      within(panel()).getByRole("button", { name: "Show retired (1)" }),
    );
    expect(
      within(
        within(panel()).getByRole("grid", { name: "Retired" }),
      ).getAllByText("Old Mill").length,
    ).toBeGreaterThan(0);
    focusRow("c4");
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await userEvent.keyboard("{ContextMenu}");
    expect(
      await screen.findByRole("menuitem", { name: /^Edit/ }),
    ).toBeDefined();
    expect(screen.queryByRole("menuitem", { name: /^Move/ })).toBeNull();
    expect(fetch.mock.calls.some(([url]) => url.endsWith("/position"))).toBe(
      false,
    );
  });

  it("offers no Retire in the menu of a choice only drafted to be added", async () => {
    // Given Northmere only drafted to be added to Locations
    await openPanel({ "GET /api/lists": addingNorthmere });

    // When its menu is opened
    focusRow("c2");
    await userEvent.keyboard("{ContextMenu}");
    await screen.findByRole("menuitem", { name: /^Edit/ });

    // Then it offers no Retire
    expect(screen.queryByRole("menuitem", { name: /^Retire/ })).toBeNull();
  });

  it("does nothing with R on a choice only drafted to be added", async () => {
    // Given Northmere only drafted to be added to Locations
    const { fetch } = await openPanel({ "GET /api/lists": addingNorthmere });

    // When R is pressed on its row
    focusRow("c2");
    await userEvent.keyboard("r");

    // Then focus stays on it, and nothing is drafted
    await waitFor(() => {
      expect(document.activeElement).toBe(row("c2"));
    });
    expect(screen.queryByText("Drafted retiring Northmere.")).toBeNull();
    expect(fetch.mock.calls.some(([url]) => url.endsWith("/retired"))).toBe(
      false,
    );
  });

  it("says when a choice cannot be retired", async () => {
    await openPanel({
      "PUT /api/lists/l1/choices/c3/retired": () => refusal(500),
    });
    focusRow("c3");
    await userEvent.keyboard("R");
    expect(
      await screen.findByText(
        "Fathom could not retire Corran Quay. Try again in a moment.",
      ),
    ).toBeDefined();
  });
});
