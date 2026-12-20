// SPDX-License-Identifier: Apache-2.0

// Tests for Remove in a record's menu: turned off, before it is chosen, while another record names
// the record or the work has allocations, with a line saying why, which describes the item.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { turnedOffItem } from "./test-menus.tsx";
import { recordDraft } from "./test-support.tsx";
import {
  activity,
  answers,
  featurePlan,
  first,
  milestone,
  openPage,
  plan,
  planEditor,
  project,
  projectId,
  proposal,
  proposalId,
  rowMenu,
  sidePanel,
} from "./test-projects-page.tsx";

const openFeatures = (shown: Parameters<typeof featurePlan>[0]) =>
  openPage("/features", featurePlan(shown), answers, planEditor);

describe("removing a record another names", () => {
  it("is turned off for a proposal while a project names it, the line describing it", async () => {
    // Given a project naming the proposal
    await openPage(
      "/projects?tab=proposals",
      plan({ projects: [project({ proposalIds: [proposalId] })] }),
    );

    // Then Remove proposal is turned off, described by the project it names
    expect(
      turnedOffItem(
        await rowMenu("Fictional Proposal"),
        "Remove proposal",
        "FP-1 Fictional Project names this proposal.",
      ),
    ).toBeDefined();
  });

  it("is offered for a proposal no project names", async () => {
    await openPage(
      "/projects?tab=proposals",
      plan({ projects: [project({ proposalIds: [] })] }),
    );

    const item = within(await rowMenu("Fictional Proposal")).getByRole(
      "menuitem",
      { name: "Remove proposal" },
    );
    expect(item.hasAttribute("aria-disabled")).toBe(false);
    expect(item.hasAttribute("aria-describedby")).toBe(false);
  });

  it("is turned off for a project while an activity names it", async () => {
    await openPage(
      "/projects?tab=projects",
      plan({
        proposals: [proposal()],
        projects: [project({ proposalIds: [] })],
        activities: [activity()],
      }),
    );

    expect(
      turnedOffItem(
        await rowMenu("Fictional Project"),
        "Remove project",
        "Fictional Migration names this project.",
      ),
    ).toBeDefined();
  });

  it("is turned off for a project while a milestone of its whose removal was rejected stays", async () => {
    // Given a project with a milestone whose removal an Approver rejected
    await openPage(
      "/projects?tab=projects",
      plan({
        proposals: [proposal()],
        projects: [
          project({
            proposalIds: [],
            milestones: [
              milestone({
                draft: recordDraft({ action: "deleted", state: "rejected" }),
              }),
            ],
          }),
        ],
      }),
    );

    // Then Remove project is turned off, described by that milestone
    expect(
      turnedOffItem(
        await rowMenu("Fictional Project"),
        "Remove project",
        "An Approver kept the milestone Fictional Kickoff.",
      ),
    ).toBeDefined();
  });

  it("is turned off for a feature while a project needs it", async () => {
    await openFeatures({
      features: [first],
      projects: [project({ featureIds: [first.id] })],
    });

    expect(
      turnedOffItem(
        await rowMenu("Fictional First"),
        "Remove feature",
        "FP-1 Fictional Project names this feature.",
      ),
    ).toBeDefined();
  });
});

describe("a record whose removal was rejected", () => {
  it("says first in its details why it can't be changed", async () => {
    await openPage(
      `/projects?open=${projectId}`,
      plan({
        projects: [
          project({
            draft: recordDraft({ action: "deleted", state: "rejected" }),
          }),
        ],
      }),
    );
    await screen.findByRole("heading", { name: /Fictional Project/ });

    const [firstLabel] = sidePanel().querySelectorAll("dt");
    expect(
      within(sidePanel())
        .getByText("Its removal was rejected. Discard the draft to change it.")
        .compareDocumentPosition(firstLabel as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("removing work with allocations", () => {
  it("is turned off for a feature with allocations, before any project naming it", async () => {
    await openFeatures({
      features: [{ ...first, staffed: true }],
      projects: [project({ featureIds: [first.id] })],
    });

    expect(
      turnedOffItem(
        await rowMenu("Fictional First"),
        "Remove feature",
        "This feature has allocations, so it can't be removed. Cancel the feature instead.",
      ),
    ).toBeDefined();
  });

  it("is turned off for an activity with allocations", async () => {
    await openPage(
      "/activities",
      plan({
        projects: [project()],
        activities: [activity({ staffed: true })],
        canEditFeatures: true,
      }),
      answers,
      planEditor,
    );

    expect(
      turnedOffItem(
        await rowMenu("Fictional Migration"),
        "Remove activity",
        "This activity has allocations, so it can't be removed. Cancel the activity instead.",
      ),
    ).toBeDefined();
  });
});
