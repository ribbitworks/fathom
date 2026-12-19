// SPDX-License-Identifier: Apache-2.0

// Tests for what every page reads for the sidebar as it opens: private pages only for a role with
// Mine, and the count of new mentions once, with the server's responses simulated.

import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { avery, editor, peopleAnswer } from "./people-note-fixtures.ts";
import {
  findSidebar,
  fictionalUser,
  positions,
  readsOf,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const mentionCount = "/api/mentions/count";
const privatePages = "/api/private-pages";

// Every page's reads are answered once the sidebar shows its count of new mentions.
const settled = async () =>
  within(await findSidebar()).findByRole("link", { name: "Mentions, 1 new" });

describe("Private pages", () => {
  it("are never asked for by a role without Mine", async () => {
    // Given a Team Member, whose role has no Mine
    const fetch = serverAnswers({
      "GET /api/session": signedIn,
      [`GET ${mentionCount}`]: () => Response.json({ new: 1 }),
    });

    // When a page opens
    renderApp("/help");
    await settled();

    // Then no private pages are asked for
    expect(readsOf(fetch, privatePages)).toBe(0);
  });

  it("are asked for once by a role with Mine", async () => {
    // Given a role with Mine
    const fetch = serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: [...fictionalUser.permissions, "private-pages:make"],
        }),
      [`GET ${mentionCount}`]: () => Response.json({ new: 1 }),
      [`GET ${privatePages}`]: () => Response.json([]),
    });

    // When a page opens
    renderApp("/help");
    await settled();

    // Then its private pages are asked for once
    await waitFor(() => {
      expect(readsOf(fetch, privatePages)).toBe(1);
    });
  });
});

describe("The count of new mentions", () => {
  it("is read once as People opens on a person's details", async () => {
    // Given People's reads
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/people": peopleAnswer(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      [`GET ${mentionCount}`]: () => Response.json({ new: 1 }),
    });

    // When People opens on a person's details
    renderApp(`/people?open=${avery.employeeId}`);
    await screen.findByRole("grid", { name: "People" });
    await screen.findByRole("region", { name: avery.preferredName });
    await settled();

    // Then the count is read once
    expect(readsOf(fetch, mentionCount)).toBe(1);
  });
});
