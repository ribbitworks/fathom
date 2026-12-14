// SPDX-License-Identifier: Apache-2.0

// Tests for a list's submitted draft under one's own private change on the Lists page: its row
// shows the list as that draft makes it.

import { afterEach, expect, it, vi } from "vitest";
import { recordCell, renderApp, serverAnswers } from "./test-support.tsx";
import {
  editor,
  listsGrid,
  locations,
  noPeople,
  waiting,
} from "./test-lists-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows the submitted draft's values on its row under one's private change", async () => {
  // Given one's private description over a submitted one
  serverAnswers({
    "GET /api/session": editor,
    "GET /api/people": noPeople,
    "GET /api/lists": () =>
      Response.json({
        lists: [
          {
            ...locations,
            description: "Fictional B",
            draft: {
              ...waiting,
              action: "changed",
              changed: ["description"],
              live: { description: "Offices and labs." },
              unpublished: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: { description: "Fictional A" },
                changed: ["description"],
              },
            },
          },
        ],
      }),
  });
  renderApp("/lists");
  await listsGrid();

  // Then the submitted draft's row under it shows the submitted description
  const own = (recordCell("l1", "description") as HTMLElement).closest("tr");
  expect(own?.textContent).toContain("Fictional B");
  expect(own?.nextElementSibling?.className).toMatch(/sharedRow/);
  expect(own?.nextElementSibling?.textContent).toContain("Fictional A");
});
