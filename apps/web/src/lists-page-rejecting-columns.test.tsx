// SPDX-License-Identifier: Apache-2.0

// Tests for rejecting, on the Lists page, a list drafted with a column on a table other than People:
// the column goes with it.

import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noStreams } from "./test-drafts-page.tsx";
import {
  added,
  approver,
  chooseInListMenu,
  noPeople,
} from "./test-lists-page.tsx";
import { plan } from "./test-projects-page.tsx";
import {
  numberColumnDraft,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rejecting a list drafted with a column on Features", () => {
  it("names the column, which is rejected with it", async () => {
    const tier = {
      ...numberColumnDraft("features", "f7", "Tier"),
      type: "choice" as const,
      listId: "l5",
    };
    serverAnswers({
      "GET /api/session": approver,
      "GET /api/people": noPeople,
      "GET /api/lists": () => Response.json({ lists: [added] }),
      "GET /api/projects": () =>
        Response.json(
          plan({ featureColumns: { fields: [tier], order: [], lists: [] } }),
        ),
      "GET /api/release-streams": noStreams,
    });
    renderApp("/lists/l5");
    await screen.findByRole("heading", { name: "Teams", level: 2 });
    await chooseInListMenu("Teams", "Reject draft…");
    const rejecting = await screen.findByRole("dialog", {
      name: "Reject 3 drafts?",
    });
    expect(within(rejecting).getByText("the column Tier")).toBeDefined();
  });
});
