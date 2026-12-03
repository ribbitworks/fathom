// SPDX-License-Identifier: Apache-2.0

// Tests that People shows the rows a save answers with, without reading every person again, with the
// server's responses simulated; and reads them again for a save answered without rows.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fictionalUser,
  positions,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

const s1 = "00000000-0000-4000-8000-000000000001";

const editor = () =>
  Response.json({
    ...fictionalUser,
    permissions: ["people:edit", "people:view"],
  });

const personWith = (id: string, name: string, more: object = {}) => ({
  id,
  keyNumber: 1,
  preferredName: name,
  employeeId: id,
  positionId: "position-1",
  values: {},
  links: {},
  ...more,
});
const avery = personWith("p1", "Avery Fictional");
const blake = personWith("p2", "Blake Fictional");

// Avery renamed, as the server answers the save: as a draft only they see until they publish it.
const renamed = personWith("p1", "Avery Renamed", {
  draft: {
    action: "changed",
    changed: ["preferredName"],
    live: { preferredName: "Avery Fictional", values: {} },
    state: "waiting",
    unpublished: true,
    madeBy: "Fictional User",
    madeAt: "2026-12-03T09:00:00.000Z",
  },
});

const people = () =>
  Response.json({
    people: [avery, blake],
    fields: [],
    order: ["preferredName", "employeeId"],
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openPeople(
  saved: () => Response,
): Promise<{ reads: () => number }> {
  const fetch = serverAnswers({
    "GET /api/session": editor,
    "GET /api/people": people,
    "GET /api/lists": () => Response.json({ lists: [positions] }),
    "GET /api/unpublished": () => Response.json({ changes: [] }),
    "PATCH /api/people/p1": saved,
  });
  renderApp("/people");
  await screen.findByRole("grid", { name: "People" });
  const peopleReads = () =>
    fetch.mock.calls.filter(
      ([url, init]) =>
        (init?.method ?? "GET") === "GET" && url === "/api/people",
    ).length;
  return { reads: peopleReads };
}

async function rename() {
  document.getElementById("cell-p1-preferredName")?.focus();
  await userEvent.keyboard("Avery Renamed{Enter}");
}

describe("a save on People", () => {
  it("shows the rows it answers with, reading no one again", async () => {
    const { reads } = await openPeople(() =>
      Response.json({
        changeSetId: s1,
        rows: { changed: [renamed], gone: [] },
      }),
    );
    const before = reads();
    await rename();
    // Its draft's mark, which only the server's row gives
    await waitFor(() => {
      expect(
        document
          .getElementById("cell-p1-preferredName")
          ?.closest("tr")
          ?.querySelector('[class*="unpublishedMark"]'),
      ).not.toBeNull();
    });
    expect(reads()).toBe(before);
  });

  it("reads everyone again when answered without rows", async () => {
    const { reads } = await openPeople(() =>
      Response.json({ changeSetId: s1 }),
    );
    const before = reads();
    await rename();
    await waitFor(() => {
      expect(reads()).toBe(before + 1);
    });
  });
});
