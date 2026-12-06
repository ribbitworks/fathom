// SPDX-License-Identifier: Apache-2.0

// Tests for moving pages under Mine: Alt with the arrow keys, a drop, and the page's ⋯, each saved
// at once and undone by Cmd+Z, with the server's responses simulated. Dragging needs a browser's
// layout, which the simulated browser lacks, so the drop is made by calling the handler the sidebar
// gives the drag-and-drop library.

import type * as DragAndDrop from "@hello-pangea/dnd";
import type { DropResult } from "@hello-pangea/dnd";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { followUps, pageAnswers, pageId } from "./test-private-pages.ts";
import { bodyOf, renderApp, serverAnswers } from "./test-support.tsx";

const dropped = vi.hoisted(() => ({
  onDragEnd: undefined as ((result: DropResult) => void) | undefined,
}));

vi.mock("@hello-pangea/dnd", async (importOriginal) => {
  const actual = await importOriginal<typeof DragAndDrop>();
  return {
    ...actual,
    DragDropContext: (props: Parameters<typeof actual.DragDropContext>[0]) => {
      dropped.onDragEnd = props.onDragEnd as (result: DropResult) => void;
      return createElement(actual.DragDropContext, props);
    },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Five fictional pages under Mine, the first of them the one pageAnswers opens.
const pages = Array.from({ length: 5 }, (_, index) => ({
  id:
    index === 0
      ? pageId
      : `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  name: `Fictional page ${String(index + 1)}`,
  position: index,
}));

const movePath = `/api/private-pages/${pageId}/position`;

function answers(
  move: () => Response = () => Response.json({ changeSetId: "cs1" }),
) {
  return serverAnswers({
    ...pageAnswers(followUps([])),
    "GET /api/private-pages": () => Response.json(pages),
    "GET /api/account-settings": () => Response.json({ foldedSections: [] }),
    [`PUT ${movePath}`]: move,
    "POST /api/undo/cs1": () => Response.json({ changeSetId: "cs2" }),
  });
}

const mine = () => screen.getByRole("group", { name: "Mine" });

const order = () =>
  within(mine())
    .getAllByRole("link")
    .map((link) => link.textContent.replace("Fictional page ", ""))
    .join("");

async function openFirst() {
  renderApp(`/mine/${pageId}`);
  return within(await screen.findByRole("group", { name: "Mine" })).findByRole(
    "link",
    { name: "Fictional page 1" },
  );
}

describe("moving a page under Mine from the keyboard", () => {
  it("moves it a place with Alt and the down arrow, saved at once, keeping focus", async () => {
    // Given the first page's link focused
    const fetch = answers();
    const first = await openFirst();
    first.focus();

    // When Alt and the down arrow are pressed
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    // Then it is second, saved there, and keeps focus
    expect(order()).toBe("21345");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath)).toEqual([{ position: 1 }]);
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Fictional page 1");
    });
  });

  it("moves nothing above the first page, or with another key", async () => {
    const fetch = answers();
    const first = await openFirst();
    first.focus();

    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}");

    expect(order()).toBe("12345");
    expect(bodyOf(fetch, "PUT", movePath)).toEqual([]);
  });

  it("undoes the move with Cmd+Z", async () => {
    const fetch = answers();
    const first = await openFirst();
    first.focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath)).toHaveLength(1);
    });

    await userEvent.keyboard("{Meta>}z{/Meta}");

    await waitFor(() => {
      expect(order()).toBe("12345");
    });
    expect(fetch).toHaveBeenCalledWith("/api/undo/cs1", expect.anything());
  });

  it("goes back when the server refuses the move, saying so", async () => {
    answers(() => new Response(null, { status: 500 }));
    const first = await openFirst();
    first.focus();

    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    expect(
      await screen.findByText("Fathom could not move Fictional page 1."),
    ).toBeDefined();
    await waitFor(() => {
      expect(order()).toBe("12345");
    });
  });
});

describe("dragging a page under Mine", () => {
  it("moves it to where it is dropped", async () => {
    const fetch = answers();
    await openFirst();

    act(() => {
      dropped.onDragEnd?.({
        draggableId: pageId,
        type: "DEFAULT",
        reason: "DROP",
        mode: "FLUID",
        source: { index: 0, droppableId: "mine" },
        destination: { index: 2, droppableId: "mine" },
        combine: null,
      });
    });

    expect(order()).toBe("23145");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath)).toEqual([{ position: 2 }]);
    });
  });

  it("moves nothing when dropped where it was", async () => {
    const fetch = answers();
    await openFirst();

    act(() => {
      dropped.onDragEnd?.({
        draggableId: pageId,
        type: "DEFAULT",
        reason: "DROP",
        mode: "FLUID",
        source: { index: 0, droppableId: "mine" },
        destination: null,
        combine: null,
      });
    });

    expect(order()).toBe("12345");
    expect(bodyOf(fetch, "PUT", movePath)).toEqual([]);
  });
});

describe("moving a page from its ⋯", () => {
  it("offers the moves, turned off where it can't go, and moves it to the bottom", async () => {
    // Given the first page open
    const fetch = answers();
    await openFirst();
    const actions = await screen.findByRole("button", {
      name: "Actions for Fictional page 1",
    });

    // When its ⋯ is opened
    await userEvent.click(actions);

    // Then it can't move up, and Move to bottom moves it last, with focus back on the ⋯
    for (const item of ["Move to top", "Move up"]) {
      expect(
        (await screen.findByRole("menuitem", { name: item })).hasAttribute(
          "data-disabled",
        ),
      ).toBe(true);
    }
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Move to bottom" }),
    );
    expect(order()).toBe("23451");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath)).toEqual([{ position: 4 }]);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(actions);
    });
  });
});
