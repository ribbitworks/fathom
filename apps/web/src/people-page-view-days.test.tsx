// SPDX-License-Identifier: Apache-2.0

// Tests of a saved view on People keeping the day it shows.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDay } from "./day-formats.ts";
import { bodyOf } from "./test-support.tsx";
import {
  address,
  chooseView,
  choose,
  openAt,
  peopleAnswer,
  s1,
  viewer,
  viewsMenu,
} from "./test-people-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a saved view keeping its day", () => {
  const earlier = "2025-03-01";
  const kept = "00000000-0000-4000-8000-0000000000b1";
  const plain = "00000000-0000-4000-8000-0000000000b2";
  const harbour = {
    id: kept,
    name: "Harbour",
    scope: "personal",
    definition: { search: "avery", day: earlier },
    canChange: true,
    canShare: false,
  };
  const everyone = {
    id: plain,
    name: "Everyone",
    scope: "personal",
    definition: { search: "a" },
    canChange: true,
    canShare: false,
  };
  const onEarlier = { [`GET /api/people?on=${earlier}`]: peopleAnswer };

  async function saveFrom(path: string, keep: boolean) {
    const opened = await openAt(path, {
      ...onEarlier,
      "POST /api/views/people": () =>
        Response.json({ view: harbour, changeSetId: s1 }, { status: 201 }),
    });
    await chooseView("Save view…");
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    const keeping = within(dialog).getByRole("checkbox", {
      name: "Keep this day",
    });
    expect((keeping as HTMLInputElement).checked).toBe(false);
    if (keep) await userEvent.click(keeping);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Harbour{Enter}",
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    return opened;
  }

  it("keeps the day shown when Keep this day is ticked, staying on it", async () => {
    // Given People on an earlier day
    // When the view is saved keeping the day
    const { fetch, history } = await saveFrom(
      `/people?day=${earlier}&search=avery`,
      true,
    );

    // Then the day is saved with the view, and the page stays on it
    expect(bodyOf(fetch, "POST", "/api/views/people")).toEqual([
      {
        name: "Harbour",
        scope: "personal",
        definition: { search: "avery", day: earlier },
      },
    ]);
    expect(address(history)).toContain(`day=${earlier}`);
    expect(address(history)).toContain(`view=${kept}`);
  });

  it("keeps no day unless asked, staying on the day shown", async () => {
    // Given People on an earlier day
    // When the view is saved without keeping the day
    const { fetch, history } = await saveFrom(
      `/people?day=${earlier}&search=avery`,
      false,
    );

    // Then no day is saved, and the page stays on the day shown
    expect(bodyOf(fetch, "POST", "/api/views/people")).toEqual([
      { name: "Harbour", scope: "personal", definition: { search: "avery" } },
    ]);
    expect(address(history)).toContain(`day=${earlier}`);
  });

  it("saves a view of the day alone, the box starting ticked and the date included", async () => {
    // Given People on an earlier day, its view otherwise the table's own
    const { fetch } = await openAt(`/people?day=${earlier}`, {
      ...onEarlier,
      "POST /api/views/people": () =>
        Response.json({ view: harbour, changeSetId: s1 }, { status: 201 }),
    });

    // When saving the view
    await chooseView("Save view…");
    const dialog = await screen.findByRole("dialog", { name: "Save view" });

    // Then Keep this day starts ticked, and Includes names the date
    const keeping = within(dialog).getByRole("checkbox", {
      name: "Keep this day",
    });
    expect((keeping as HTMLInputElement).checked).toBe(true);
    const included = within(dialog).getByRole("definition");
    expect(included.textContent).toBe(formatDay(earlier));

    // And, saved, the view keeps the day alone
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Harbour{Enter}",
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/views/people")).toEqual([
        { name: "Harbour", scope: "personal", definition: { day: earlier } },
      ]);
    });
  });

  it("clears a view keeping the day alone", async () => {
    // Given a view keeping only a day, applied
    const dayAlone = { ...harbour, definition: { day: earlier } };
    const { history } = await openAt(`/people?day=${earlier}&view=${kept}`, {
      ...onEarlier,
      "GET /api/views/people": () => Response.json([dayAlone]),
    });

    // When it is cleared
    await chooseView("Clear view");

    // Then no view is applied
    await waitFor(() => {
      expect(address(history)).not.toContain("view=");
    });
  });

  it("keeps today's date when ticked on today", async () => {
    // Given People on today
    // When the view is saved keeping the day
    const { fetch } = await saveFrom("/people?search=avery", true);

    // Then today's date is saved with it
    const [sent] = bodyOf(fetch, "POST", "/api/views/people") as {
      definition: { day?: string };
    }[];
    expect(sent?.definition.day).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });

  it("offers no day to keep to a role that sees no other day", async () => {
    // Given a role that sees People on today alone
    await openAt("/people?search=avery", { "GET /api/session": viewer });

    // When saving the view
    await chooseView("Save view…");
    const dialog = await screen.findByRole("dialog", { name: "Save view" });

    // Then nothing offers to keep the day
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toBeDefined();
    expect(
      within(dialog).queryByRole("checkbox", { name: "Keep this day" }),
    ).toBeNull();
  });

  it("names the day beside a view keeping one, and opens it on that day", async () => {
    // Given a view kept on an earlier day, and one keeping none
    const { history } = await openAt("/people", {
      ...onEarlier,
      "GET /api/views/people": () => Response.json([harbour, everyone]),
    });
    const menu = await viewsMenu();
    expect(
      within(menu).getByRole("menuitem", {
        name: `Harbour, ${formatDay(earlier)}`,
      }),
    ).toBeDefined();
    expect(
      within(menu).getByRole("menuitem", { name: "Everyone" }),
    ).toBeDefined();

    // When the view keeping the day is chosen
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: /^Harbour/u }),
    );

    // Then the page shows that day
    await waitFor(() => {
      expect(address(history)).toContain(`day=${earlier}`);
    });
    expect(address(history)).toContain(`view=${kept}`);
  });

  // The page opened with its last view being the saved view given, sent without a day, as the
  // server sends a last view.
  const reopenOn = (
    view: typeof harbour | typeof everyone,
    views = () => Response.json([harbour, everyone]),
  ) =>
    openAt("/people", {
      ...onEarlier,
      "GET /api/views/people": views,
      "GET /api/last-views": () =>
        Response.json({
          people: {
            table: "people",
            definition: { search: view.definition.search },
            view: view.id,
          },
        }),
      "PUT /api/last-views/people": () => new Response(null, { status: 204 }),
    });

  it("reopens on the day of a last view keeping one", async () => {
    // Given People's last view keeps an earlier day
    // When People opens
    const { history } = await reopenOn(harbour);

    // Then the page shows the view on its day
    await waitFor(() => {
      expect(address(history)).toContain(`day=${earlier}`);
    });
    expect(address(history)).toContain(`view=${kept}`);
  });

  it("reopens a last view on today when the views can't be read", async () => {
    // Given People's last view keeps an earlier day, and the views can't be read
    // When People opens
    const { history } = await reopenOn(harbour, () =>
      Response.json({ error: "Down" }, { status: 503 }),
    );

    // Then the page shows the view on today
    expect(address(history)).toContain(`view=${kept}`);
    expect(address(history)).not.toContain("day=");
  });

  it("reopens a last view keeping no day on today", async () => {
    // Given People's last view keeps no day
    // When People opens
    const { history } = await reopenOn(everyone);

    // Then the page shows the view on today
    expect(
      await screen.findByRole("button", { name: "Views: Everyone" }),
    ).toBeDefined();
    expect(address(history)).toContain(`view=${plain}`);
    expect(address(history)).not.toContain("day=");
  });

  it("opens a view keeping no day on today, from another day", async () => {
    // Given People on an earlier day
    const { history } = await openAt(`/people?day=${earlier}`, {
      ...onEarlier,
      "GET /api/views/people": () => Response.json([harbour, everyone]),
    });

    // When the view keeping no day is chosen
    await chooseView("Everyone");

    // Then the page shows today
    await waitFor(() => {
      expect(address(history)).toContain(`view=${plain}`);
    });
    expect(address(history)).not.toContain("day=");
  });

  it("keeps the view's day when it is updated", async () => {
    // Given the view kept on a day, applied and changed
    const { fetch } = await openAt(
      `/people?day=${earlier}&search=avery&view=${kept}`,
      {
        ...onEarlier,
        "GET /api/views/people": () => Response.json([harbour]),
        [`PUT /api/views/people/${kept}`]: () =>
          Response.json({ view: harbour, changeSetId: s1 }),
      },
    );
    await choose("Name", "Sort A to Z");

    // When it is updated
    await chooseView("Update view");

    // Then its day is kept with it
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `/api/views/people/${kept}`)).toEqual([
        {
          definition: {
            search: "avery",
            sort: ["preferredName"],
            day: earlier,
          },
        },
      ]);
    });
  });

  it("keeps the day shown as the view changes", async () => {
    // Given People on an earlier day
    const { history } = await openAt(`/people?day=${earlier}`, onEarlier);

    // When the view changes
    await choose("Name", "Sort A to Z");

    // Then the page stays on that day
    await waitFor(() => {
      expect(address(history)).toContain("sort=");
    });
    expect(address(history)).toContain(`day=${earlier}`);
  });
});
