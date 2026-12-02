// SPDX-License-Identifier: Apache-2.0

// Tests for a person's or a feature's draft holding details the role can't see on the Drafts page,
// against a simulated server.

import { noColumnValues, startingPlanningSettings } from "@fathom/shared";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { draftPanelId } from "./drafts-panel.tsx";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";
import {
  answers as planAnswers,
  featurePlan,
  later,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const draftOf = (holdsUnseen: boolean) => ({
  action: "changed" as const,
  state: "waiting" as const,
  madeBy: "Fictional Editor",
  madeAt: "2026-10-30T15:00:00.000Z",
  ...(holdsUnseen ? { holdsUnseen: true as const } : {}),
});

// A change of name, which the role sees, in a draft the server marks as holding more it can't: a
// person's, or a feature's, beside what the Drafts page reads for each.
const kinds = {
  person: (holdsUnseen: boolean) => ({
    permissions: ["people:approve", "people:view"],
    answers: {
      "GET /api/people": () =>
        Response.json({
          people: [
            {
              id: "p1",
              keyNumber: 1,
              preferredName: "Avery Fictional",
              employeeId: "E-p1",
              positionId: "position-1",
              values: {},
              links: {},
              draft: {
                ...draftOf(holdsUnseen),
                changed: ["preferredName"],
                live: { preferredName: "Avery Old", values: {}, links: {} },
              },
            },
          ],
          fields: [],
          order: [],
        }),
    },
  }),
  feature: (holdsUnseen: boolean) => ({
    permissions: ["features:approve", "features:view", "plan:view"],
    answers: {
      ...planAnswers,
      "GET /api/projects": () =>
        Response.json(
          featurePlan({
            features: [
              {
                ...later,
                draft: {
                  ...draftOf(holdsUnseen),
                  changed: ["name"],
                  live: {
                    name: "Fictional Earlier",
                    values: {},
                    ...noColumnValues(),
                  },
                  uses: [],
                },
              },
            ],
          }),
        ),
    },
  }),
};

const openDrafts = (
  kind: keyof typeof kinds,
  holdsUnseen: boolean,
  address: string,
) => {
  // The kind is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  const { permissions, answers } = kinds[kind](holdsUnseen);
  serverAnswers({
    "GET /api/session": () => Response.json({ ...fictionalUser, permissions }),
    "GET /api/lists": () => Response.json({ lists: [] }),
    "GET /api/release-streams": () =>
      Response.json({
        streams: [],
        canEditStreams: false,
        canEditReleases: false,
      }),
    "GET /api/planning-settings": () => Response.json(startingPlanningSettings),
    ...answers,
  });
  renderApp(address);
};

describe.each(["person", "feature"] as const)(
  "a %s's draft holding details the role can't see",
  (kind) => {
    it("is left out of To decide", async () => {
      openDrafts(kind, true, "/drafts");
      expect(
        await screen.findByRole("tab", { name: /^To decide\s*0$/u }),
      ).toBeDefined();
    });

    it("needs another approver, saying why in its details", async () => {
      // Given the draft on All drafts
      openDrafts(kind, true, "/drafts?tab=all");
      const marked = await screen.findByText("Needs another approver");
      const row = marked.closest("tr");
      expect(row).not.toBeNull();
      // When its details are opened
      await userEvent.click(
        within(row as HTMLElement).getByRole("button", { name: /details/u }),
      );
      // Then they say why, and offer no decision
      const details = await screen.findByText(
        "This role can't see all of this draft's details, so another approver must decide this draft.",
      );
      expect(details.closest(`#${draftPanelId}`)).not.toBeNull();
      expect(
        within(
          document.getElementById(draftPanelId) as HTMLElement,
        ).queryByRole("button", { name: "Approve draft…" }),
      ).toBeNull();
    });

    it("is decided when the role sees all it holds", async () => {
      openDrafts(kind, false, "/drafts");
      expect(
        await screen.findByRole("tab", { name: /^To decide\s*1$/u }),
      ).toBeDefined();
    });
  },
);
