// SPDX-License-Identifier: Apache-2.0

// Tests that a changed cell shows its draft's mark at once, before its save is answered, on People
// and on Features, with the server's responses simulated.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featurePlan, later, open } from "./test-projects-page.tsx";
import {
  fictionalUser,
  positions,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const unanswered = () => new Promise<Response>(() => undefined);

const typeInCell = async (id: string, column: string) => {
  act(() => {
    recordCell(id, column)?.focus();
  });
  await userEvent.keyboard("Changed{Enter}");
};

const markIn = (id: string, column: string) =>
  recordCell(id, column)?.querySelector('[class*="privateMark"]');

describe("a changed cell whose save isn't answered yet", () => {
  it("shows its draft's mark on People", async () => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: ["people:edit", "people:view"],
        }),
      "GET /api/people": () =>
        Response.json({
          people: [
            {
              id: "p1",
              keyNumber: 1,
              preferredName: "Avery Fictional",
              employeeId: "E1",
              positionId: "position-1",
              values: {},
              links: {},
            },
          ],
          fields: [],
          order: ["preferredName", "employeeId"],
        }),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "PATCH /api/people/p1": unanswered,
    });
    renderApp("/people");
    await screen.findByRole("grid", { name: "People" });

    await typeInCell("p1", "employeeId");

    await waitFor(() => {
      expect(markIn("p1", "employeeId")).not.toBeNull();
    });
  });

  it("loses the mark with the value when the save fails", async () => {
    let fail: ((response: Response) => void) | undefined;
    await open(featurePlan(), {
      [`PUT /api/features/${later.id}`]: () =>
        new Promise<Response>((resolve) => {
          fail = resolve;
        }),
    });
    await typeInCell(later.id, "name");
    await waitFor(() => {
      expect(markIn(later.id, "name")).not.toBeNull();
    });

    fail?.(refusal(500, "Down"));

    await waitFor(() => {
      expect(markIn(later.id, "name")).toBeNull();
    });
    expect(recordCell(later.id, "name")?.textContent).toContain(later.name);
  });

  it("shows its draft's mark on Features", async () => {
    await open(featurePlan(), {
      [`PUT /api/features/${later.id}`]: unanswered,
    });

    await typeInCell(later.id, "name");

    await waitFor(() => {
      expect(markIn(later.id, "name")).not.toBeNull();
    });
  });
});
