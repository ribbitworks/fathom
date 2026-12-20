// SPDX-License-Identifier: Apache-2.0

// Tests for rejecting, on the Lists page, a list drafted with a column on a table other than People.

import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noStreams } from "./test-drafts-page.tsx";
import { streamsAnswer } from "./test-releases.ts";
import {
  added,
  approver,
  chooseInListMenu,
  noPeople,
} from "./test-lists-page.tsx";
import { plan } from "./test-projects-page.tsx";
import {
  fictionalUser,
  numberColumnDraft,
  readsOf,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const tierOn = (table: "features" | "releases") => ({
  ...numberColumnDraft(table, "f7", "Tier"),
  type: "choice" as const,
  listId: "l5",
});

async function rejectTeams() {
  renderApp("/lists/l5");
  await screen.findByRole("heading", { name: "Teams", level: 2 });
  await chooseInListMenu("Teams", "Reject draft…");
  return screen.findByRole("dialog", { name: "Reject 3 drafts?" });
}

describe("rejecting a list drafted with a column on Features", () => {
  it("names the column, which is rejected with it", async () => {
    const tier = tierOn("features");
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
    const rejecting = await rejectTeams();
    expect(within(rejecting).getByText("adding the column Tier")).toBeDefined();
  });
});

describe("rejecting a list drafted with a column on Releases", () => {
  it("names the column, without reading the plan for a role that can't see it", async () => {
    const fetch = serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: [
            "configuration:view",
            "configuration:approve",
            "features:approve",
            "people:view",
            "personal:view",
            "confidential:view",
          ],
        }),
      "GET /api/people": noPeople,
      "GET /api/lists": () => Response.json({ lists: [added] }),
      "GET /api/release-streams": streamsAnswer([], {
        releaseColumns: { fields: [tierOn("releases")], order: [], lists: [] },
      }),
    });
    const rejecting = await rejectTeams();
    expect(within(rejecting).getByText("adding the column Tier")).toBeDefined();
    expect(readsOf(fetch, "/api/projects")).toBe(0);
  });
});
