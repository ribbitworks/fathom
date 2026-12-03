// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts page's drafts of allocations: listed as their person on their work, with the
// months they change, approved as allocations, and linked to their details on Capacity.

import type { Allocations } from "@fathom/shared";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seesAllocations } from "./test-capacity.tsx";
import { bodyOf } from "./test-support.tsx";
import {
  entries,
  openDrafts,
  peopleWith,
  s1,
  session,
  showOn,
} from "./test-drafts-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const allocations: Allocations = {
  allocations: [
    {
      id: "a-1",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-03": 50 },
      draft: {
        action: "changed",
        months: { "2027-03": 25, "2027-05": null },
        state: "waiting",
        madeBy: "Fictional Manager",
        madeAt: "2026-10-30T15:00:00.000Z",
      },
    },
    {
      id: "a-2",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-06": 100 },
    },
  ],
  features: [
    {
      id: "f-checkout",
      name: "Checkout",
      meaning: "in-progress",
      colour: null,
    },
  ],
  activities: [],
};

const chart = {
  people: [
    {
      id: "p-casey",
      preferredName: "Casey Fictional",
      keyNumber: 1,
      employeeId: "E-1",
      position: "Fictional Engineer",
      teamName: null,
      teamColour: null,
      managerId: null,
    },
  ],
  drafted: [],
};

const open = (permissions: readonly string[]) =>
  openDrafts({
    "GET /api/session": session([...permissions]),
    "GET /api/people": peopleWith([]),
    "GET /api/allocations": () => Response.json(allocations),
    "GET /api/org-chart": () => Response.json(chart),
    "GET /api/feature-teams": () => Response.json({ teams: [] }),
    "POST /api/drafts/approval": () => Response.json({ changeSetId: s1 }),
  });

// A role that opens Allocations, so sees people too, as the Drafts page needs, and approves them.
const approver = [...seesAllocations, "allocations:approve"];

describe("drafts of allocations on the Drafts page", () => {
  it("lists each as its person on its work, with the months it changes", async () => {
    await open(approver);
    expect(await entries()).toEqual([
      "Casey Fictional on Checkout, Draft | Changed | Waiting | Checkout 25% from Mar 2027 to Apr 2027; 0% from May 2027 | Allocation | Allocations | Fictional Manager | Oct 30, 2026 | ",
    ]);
  });

  it("approves one as an allocation", async () => {
    const { fetch } = await open(approver);
    await userEvent.click(
      await screen.findByRole("checkbox", {
        name: "Select the draft of Casey Fictional on Checkout",
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Approve 1 draft…" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" }),
    );
    expect(await screen.findByText("Approved 1 draft.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/drafts/approval")).toEqual([
      expect.objectContaining({
        records: [{ type: "allocation", id: "a-1" }],
      }),
    ]);
  });

  it("links one to its details on Capacity's Allocations", async () => {
    await open(approver);
    expect(await showOn("Casey Fictional on Checkout", "Capacity")).toBe(
      "/capacity?mode=allocations&open=a-1",
    );
  });

  it("lists none for a role that doesn't see allocations", async () => {
    await open(["people:view"]);
    expect(screen.queryByText("Casey Fictional on Checkout")).toBeNull();
  });
});
