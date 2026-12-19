// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts page's drafts of allocations: listed as their person on their work, with the
// months they change, approved as allocations, and linked to their details on Capacity.

import type { Allocations } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seesAllocations } from "./test-capacity.tsx";
import { bodyOf } from "./test-support.tsx";
import {
  approveOne,
  entries,
  noPlan,
  noPlanChoices,
  openDrafts,
  peopleWith,
  person,
  s1,
  session,
  showOn,
} from "./test-drafts-page.tsx";
import { refusal } from "./test-refusal.ts";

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
      id: "a-3",
      personId: null,
      plannedHireId: "h-tester",
      featureId: "f-checkout",
      activityId: null,
      months: {},
      draft: {
        action: "created",
        months: { "2027-04": 100 },
        state: "waiting",
        madeBy: "Fictional Manager",
        madeAt: "2026-10-29T15:00:00.000Z",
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

// Casey has left, and the org chart wouldn't name them; People does, and names the planned hire.
const people = peopleWith([
  person("p-casey", "Casey Fictional", { endDate: "2026-01-30" }),
  person("h-tester", "Payments tester", { kind: "planned-hire" }),
]);

const open = (permissions: readonly string[]) =>
  openDrafts({
    "GET /api/session": session([...permissions]),
    "GET /api/people": people,
    "GET /api/allocations": () => Response.json(allocations),
    "GET /api/org-chart": () => Response.json({ people: [], drafted: [] }),
    "GET /api/feature-teams": () => Response.json({ teams: [] }),
    "POST /api/drafts/approval": () => Response.json({ changeSetId: s1 }),
  });

// A role that opens Allocations, so sees people too, as the Drafts page needs, and approves them.
const approver = [...seesAllocations, "allocations:approve"];

describe("drafts of allocations on the Drafts page", () => {
  it("lists each as its person or planned hire on its work, with the months it changes, though they've left", async () => {
    await open(approver);
    expect(await entries()).toEqual([
      "Casey Fictional on Checkout, Draft | Changed | Waiting | Checkout 25% from Mar 2027 to Apr 2027; 0% from May 2027 | Allocation | Allocations | Fictional Manager | Oct 30, 2026 | ",
      "Payments tester on Checkout, Draft: added | Added | Waiting | Checkout 100% from Apr 2027 | Allocation | Allocations | Fictional Manager | Oct 29, 2026 | ",
    ]);
  });

  it("approves one as an allocation", async () => {
    const { fetch } = await open(approver);
    await approveOne("Casey Fictional on Checkout");
    expect(bodyOf(fetch, "POST", "/api/drafts/approval")).toEqual([
      expect.objectContaining({
        records: [{ type: "allocation", id: "a-1" }],
      }),
    ]);
  });

  it("links one to its details on Capacity's Allocations", async () => {
    await open(approver);
    expect(await showOn("Casey Fictional on Checkout", "Capacity")).toBe(
      "/capacity?mode=people&open=a-1",
    );
  });

  it("copies a link to one's details on Capacity from its row's menu, as it has no key", async () => {
    // Set up before the page is drawn, so the simulated browser has a clipboard to copy to.
    const user = userEvent.setup();
    await open(approver);
    const [more] = await screen.findAllByRole("button", {
      name: "Actions for Casey Fictional on Checkout",
    });
    await user.click(more as HTMLElement);
    await user.click(
      await screen.findByRole("menuitem", { name: "Copy link" }),
    );
    expect(await screen.findByText("Link copied.")).toBeDefined();
    expect(await navigator.clipboard.readText()).toBe(
      `${window.location.origin}/capacity?mode=people&open=a-1`,
    );
  });

  it("lists none for a role that doesn't see allocations", async () => {
    await open(["people:view"]);
    expect(screen.queryByText("Casey Fictional on Checkout")).toBeNull();
  });

  it("reads none for a role whose allocations' View lacks the Personal details they need, which the server refuses", async () => {
    await openDrafts({
      "GET /api/session": session([
        "allocations:view",
        "people:view",
        "plan:view",
      ]),
      "GET /api/people": people,
      "GET /api/allocations": () =>
        refusal(403, "Forbidden", { worded: false }),
      "GET /api/projects": noPlan,
      "GET /api/projects/choices": noPlanChoices,
    });
    expect(await screen.findByRole("grid", { name: "Drafts" })).toBeTruthy();
    expect(screen.queryByText("Casey Fictional on Checkout")).toBeNull();
  });
});
