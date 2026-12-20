// SPDX-License-Identifier: Apache-2.0

// Tests for moving pages under Mine: Alt with the arrow keys, a drop, and the page's ⋯, each saved
// at once and undone by Cmd+Z, with the server's responses simulated and the drop made as
// test-drag.ts sets out.

import type { SidebarSection } from "@fathom/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drop } from "./test-drag.ts";
import { followUps, pageAnswers, pageId } from "./test-private-pages.ts";
import { bodyOf, renderApp, serverAnswers } from "./test-support.tsx";

vi.mock("@hello-pangea/dnd", async (importOriginal) =>
  (await import("./test-drag.ts")).withDropCaught(importOriginal),
);

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

// Fictional pages under Mine, named by their place from 1; the one at `open` is the page
// pageAnswers opens.
const pagesOf = (count: number, open: number) =>
  Array.from({ length: count }, (_, index) => ({
    id:
      index === open
        ? pageId
        : `20000000-0000-4000-8000-${String(index + 100).padStart(12, "0")}`,
    name: `Fictional page ${String(index + 1)}`,
    position: index,
  }));

const movePath = (id: string) => `/api/private-pages/${id}/position`;

const moveSet = "30000000-0000-4000-8000-000000000001";
const undoSet = "30000000-0000-4000-8000-000000000002";

// The server keeping each move, and its Undo, as it does.
function answers({
  count = 5,
  open = 0,
  folded = [],
  move = () => Response.json({ changeSetId: moveSet }),
}: {
  count?: number;
  open?: number;
  folded?: SidebarSection[];
  move?: () => Response;
} = {}) {
  const pages = pagesOf(count, open);
  let kept = pages;
  let beforeMove = pages;
  const moved = (id: string) => (init?: RequestInit) => {
    const answer = move();
    if (!answer.ok) return answer;
    const { position } = JSON.parse(init?.body as string) as {
      position: number;
    };
    const page = kept.find((one) => one.id === id);
    const others = kept.filter((one) => one.id !== id);
    beforeMove = kept;
    kept = [
      ...others.slice(0, position),
      ...(page === undefined ? [] : [page]),
      ...others.slice(position),
    ].map((one, index) => ({ ...one, position: index }));
    return answer;
  };
  return {
    pages,
    fetch: serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(kept),
      "GET /api/account-settings": () =>
        Response.json({
          foldedSections: folded,
          lastPages: {},
          newestFirst: false,
        }),
      ...Object.fromEntries(
        pages.map(({ id }) => [`PUT ${movePath(id)}`, moved(id)]),
      ),
      [`POST /api/undo/${moveSet}`]: () => {
        kept = beforeMove;
        return Response.json({ changeSetId: undoSet });
      },
    }),
  };
}

const mine = () => screen.getByRole("group", { name: "Mine" });

const order = () =>
  within(mine())
    .getAllByRole("link")
    .map((link) => link.textContent.replace("Fictional page ", ""))
    .join(" ");

const pageLink = async (place: number) =>
  within(await screen.findByRole("group", { name: "Mine" })).findByRole(
    "link",
    { name: `Fictional page ${String(place)}` },
  );

async function openFirst() {
  renderApp(`/mine/${pageId}`);
  return pageLink(1);
}

describe("moving a page under Mine from the keyboard", () => {
  it("moves it a place with Alt and the down arrow, saved at once, keeping focus", async () => {
    // Given the first page's link focused
    const { fetch } = answers();
    const first = await openFirst();
    first.focus();

    // When Alt and the down arrow are pressed
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    // Then it is second, saved there, and keeps focus
    await waitFor(() => {
      expect(order()).toBe("2 1 3 4 5");
    });
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(pageId))).toEqual([{ position: 1 }]);
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Fictional page 1");
    });
  });

  it("moves nothing above the first page, or with another key", async () => {
    const { fetch } = answers();
    const first = await openFirst();
    first.focus();

    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}");

    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
    expect(bodyOf(fetch, "PUT", movePath(pageId))).toEqual([]);
  });

  it("moves nothing below the last page", async () => {
    const { fetch } = answers();
    await openFirst();
    (await pageLink(5)).focus();

    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
    expect(
      fetch.mock.calls.filter(([, init]) => init?.method === "PUT"),
    ).toEqual([]);
  });

  it("opens Show all for a page moved past the first 8, keeping it in sight with focus", async () => {
    // Given 10 pages, with the 8th page's link focused and Show all closed
    const { fetch, pages } = answers({ count: 10 });
    await openFirst();
    (await pageLink(8)).focus();

    // When it moves down a place
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    // Then every page shows, with it 9th and focused
    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5 6 7 9 8 10");
    });
    expect(
      within(mine()).getByRole("button", { name: "Show less" }),
    ).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Fictional page 8");
    });
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(String(pages[7]?.id)))).toEqual([
        { position: 8 },
      ]);
    });
  });

  it.each([
    ["folded", { folded: ["mine"] as SidebarSection[] }, false],
    ["in the collapsed menu", {}, true],
  ])("moves nothing while Mine is %s", async (_, setting, collapsed) => {
    if (collapsed) localStorage.setItem("fathom-sidebar-collapsed", "true");
    const { fetch } = answers(setting);
    const first = await openFirst();

    // A move takes the key press as it is made, before its save is sent.
    expect(fireEvent.keyDown(first, { key: "ArrowDown", altKey: true })).toBe(
      true,
    );
    expect(
      fetch.mock.calls.filter(([, init]) => init?.method === "PUT"),
    ).toEqual([]);
  });

  it("undoes the move with Cmd+Z", async () => {
    const { fetch } = answers();
    const first = await openFirst();
    first.focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(pageId))).toHaveLength(1);
    });

    await userEvent.keyboard("{Meta>}z{/Meta}");

    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
    expect(fetch).toHaveBeenCalledWith(
      `/api/undo/${moveSet}`,
      expect.anything(),
    );
  });

  it("goes back when the server refuses the move, saying so", async () => {
    answers({ move: () => new Response(null, { status: 500 }) });
    const first = await openFirst();
    first.focus();

    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");

    expect(
      await screen.findByText(
        "Fathom could not move Fictional page 1. Try again in a moment.",
      ),
    ).toBeDefined();
    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
  });
});

describe("dragging a page under Mine", () => {
  it("moves it to where it is dropped", async () => {
    const { fetch } = answers();
    await openFirst();

    drop("mine", pageId, 0, 2);

    await waitFor(() => {
      expect(order()).toBe("2 3 1 4 5");
    });
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(pageId))).toEqual([{ position: 2 }]);
    });
  });

  it("opens Show all for a page dropped on the open page past the first 8", async () => {
    // Given 10 pages, the 10th open, showing alone after the first 8
    const { fetch, pages } = answers({ count: 10, open: 9 });
    renderApp(`/mine/${pageId}`);
    await pageLink(10);
    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5 6 7 8 10");
    });

    // When the first is dropped in the open page's place
    drop("mine", String(pages[0]?.id), 0, 8);

    // Then every page shows, with the first last, where the open page was
    await waitFor(() => {
      expect(order()).toBe("2 3 4 5 6 7 8 9 10 1");
    });
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(String(pages[0]?.id)))).toEqual([
        { position: 9 },
      ]);
    });
  });

  it("moves nothing when dropped where it was", async () => {
    const { fetch } = answers();
    await openFirst();

    drop("mine", pageId, 0, null);

    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
    expect(bodyOf(fetch, "PUT", movePath(pageId))).toEqual([]);
  });
});

describe("moving a page from its ⋯", () => {
  it("offers the moves, turned off where it can't go, and moves it to the bottom", async () => {
    // Given the first page open
    const { fetch } = answers();
    await openFirst();
    const actions = await screen.findByRole("button", {
      name: "Actions for Follow-ups",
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
    await waitFor(() => {
      expect(order()).toBe("2 3 4 5 1");
    });
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(pageId))).toEqual([{ position: 4 }]);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(actions);
    });
  });

  it("shows no keys, which move a page only from its link, and Undo comes back to the ⋯", async () => {
    const { fetch } = answers();
    await openFirst();
    const actions = await screen.findByRole("button", {
      name: "Actions for Follow-ups",
    });
    await userEvent.click(actions);
    const down = await screen.findByRole("menuitem", { name: "Move down" });
    expect(down.textContent).toBe("Move down");
    await userEvent.click(down);
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", movePath(pageId))).toHaveLength(1);
    });
    (await pageLink(3)).focus();

    await userEvent.keyboard("{Meta>}z{/Meta}");

    await waitFor(() => {
      expect(order()).toBe("1 2 3 4 5");
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(actions);
    });
  });
});
