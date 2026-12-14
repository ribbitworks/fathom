// SPDX-License-Identifier: Apache-2.0

// Tests that discarding one's own private change to a list, a choice or an order of choices that
// stands over a submitted draft asks first, since it takes that draft away for everyone too.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { confirmDiscard, renderApp, serverAnswers } from "./test-support.tsx";
import {
  editor,
  listMenu,
  locations,
  noPeople,
  savedAs,
  sent,
} from "./test-lists-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const madeBy = {
  state: "waiting",
  madeBy: "Fictional Editor",
  madeAt: "2026-11-01T10:00:00.000Z",
  unpublished: true,
  discardable: true,
};

// The submitted draft a private change stands over.
const shared = {
  action: "changed",
  state: "waiting",
  fields: { description: "Submitted." },
  changed: ["description"],
};

const changed = {
  action: "changed",
  changed: ["description"],
  live: { description: "" },
  ...madeBy,
  shared,
};

const order = {
  live: ["c2", "c1", "c3", "c4"],
  ...madeBy,
  shared: { ...shared, fields: ["c3", "c1", "c2", "c4"], changed: [] },
};

const rowMenu = async (name: string) => {
  await userEvent.click(
    await screen.findByRole("button", { name: `Actions for ${name}` }),
  );
  return screen.findByRole("menu");
};

it.each([
  {
    what: "a list",
    list: { ...locations, draft: changed },
    menu: () => listMenu("Locations"),
    item: "Discard draft…",
    path: "/api/lists/l1/draft",
  },
  {
    what: "an order of choices",
    list: { ...locations, orderDraft: order },
    menu: () => listMenu("Locations"),
    item: "Discard new order…",
    path: "/api/lists/l1/order/draft",
  },
  {
    what: "a choice",
    list: {
      ...locations,
      choices: locations.choices.map((one) =>
        one.id === "c2" ? { ...one, draft: changed } : one,
      ),
    },
    menu: () => rowMenu("Northmere"),
    item: "Discard draft…",
    path: "/api/lists/l1/choices/c2/draft",
  },
])(
  "asks before discarding a private change to $what over a submitted draft",
  async ({ list, menu, item, path }) => {
    // Given one's own private change over a submitted draft
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/people": noPeople,
      "GET /api/lists": () => Response.json({ lists: [list] }),
      [`DELETE ${path}`]: savedAs(),
    });
    renderApp("/lists/l1");
    await screen.findByRole("heading", { name: "Locations", level: 2 });

    // When its discard is chosen, then it asks first, and discards once answered
    await userEvent.click(
      within(await menu()).getByRole("menuitem", { name: item }),
    );
    await confirmDiscard();
    await waitFor(() => {
      expect(sent(fetch, "DELETE", path)).toBe(true);
    });
  },
);
