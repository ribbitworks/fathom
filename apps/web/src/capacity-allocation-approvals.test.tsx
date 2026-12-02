// SPDX-License-Identifier: Apache-2.0

// Tests for approving and rejecting allocation drafts on Capacity's Allocations, with the server's
// responses simulated: from a row's menu, the Draft menu and an allocation's details.

import type { Allocations } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { openDraftMenu } from "./test-lists-page.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import { choices, feature, plan } from "./test-projects-page.tsx";
import { bodyOf, gridNow } from "./test-support.tsx";

const approves = [...seesAllocations, "allocations:approve"];

// Casey's Checkout drafted down to a quarter, waiting for approval.
const drafted: Allocations = {
  ...allocations,
  allocations: allocations.allocations.map((allocation) =>
    allocation.id === "a-1"
      ? {
          ...allocation,
          draft: {
            action: "changed" as const,
            state: "waiting" as const,
            months: { "2027-03": 25, "2027-05": null },
            madeBy: "Fictional Manager",
            madeAt: null,
          },
        }
      : allocation,
  ),
};

const caseyOnCheckout = { type: "allocation", id: "a-1" };

// Casey on Search too, with that allocation drafted as given, if at all.
const onSearch = (
  draft?: NonNullable<Allocations["allocations"][number]["draft"]>,
): Allocations => ({
  ...drafted,
  allocations: [
    ...drafted.allocations,
    {
      id: "a-3",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-search",
      activityId: null,
      months: { "2027-03": 25 },
      ...(draft === undefined ? {} : { draft }),
    },
  ],
  features: [
    ...drafted.features,
    { id: "f-search", name: "Search", meaning: "in-progress", colour: null },
  ],
});

const open = (
  permissions: readonly string[] = approves,
  answered: Allocations = drafted,
  search = "",
) =>
  openAllocations(search, {
    permissions,
    allocationsAnswer: () => Response.json(answered),
    more: {
      "POST /api/drafts/approval": () =>
        Response.json({ changeSetId: crypto.randomUUID() }),
      "POST /api/drafts/rejection": () =>
        Response.json({ changeSetId: crypto.randomUUID() }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "GET /api/projects": () =>
        Response.json(
          plan({
            features: [{ ...feature("Checkout", null), id: "f-checkout" }],
            activities: [],
          }),
        ),
      "GET /api/projects/choices": choices,
      "GET /api/release-streams": noStreams,
    },
  });

const rowOf = (name: string) =>
  screen.getAllByText(name)[0]?.closest("tr") as HTMLElement;

async function chooseRowAction(name: string, item: string) {
  await grid();
  const [more] = within(rowOf(name)).getAllByRole("button", {
    name: `Actions for ${name}`,
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an allocation draft", () => {
  it("is approved from its row's menu, the dialog naming its person and work", async () => {
    open();
    await chooseRowAction("Casey Fictional", "Approve Checkout's draft…");
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    expect(
      within(dialog).getByText("Casey Fictional on Checkout"),
    ).toBeTruthy();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" }),
    );
    await waitFor(() => {
      expect(
        bodyOf(vi.mocked(fetch), "POST", "/api/drafts/approval"),
      ).toMatchObject([{ records: [caseyOnCheckout] }]);
    });
  });

  it("is rejected from its row's menu, with a reason", async () => {
    open();
    await chooseRowAction("Casey Fictional", "Reject Checkout's draft…");
    const dialog = await screen.findByRole("dialog", {
      name: "Reject 1 draft?",
    });
    await userEvent.type(
      within(dialog).getByRole("textbox"),
      "Checkout needs Casey",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject" }),
    );
    await waitFor(() => {
      expect(
        bodyOf(vi.mocked(fetch), "POST", "/api/drafts/rejection"),
      ).toMatchObject([{ records: [caseyOnCheckout] }]);
    });
  });

  it("is approved with every other shown from the Draft menu", async () => {
    open();
    await grid();
    const menu = await openDraftMenu();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Approve 1 draft…" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Approve 1 draft?" }),
    ).toBeTruthy();
  });

  it("is said in its row's menu: its work, its months as drafted and who drafted it", async () => {
    open();
    await grid();
    const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain(
      "Checkout 25% from Mar 2027 to Apr 2027, by Fictional Manager",
    );
  });

  it("gives its reason in its row's menu once rejected", async () => {
    open(approves, {
      ...drafted,
      allocations: drafted.allocations.map((allocation) =>
        allocation.draft === undefined
          ? allocation
          : {
              ...allocation,
              draft: {
                ...allocation.draft,
                state: "rejected" as const,
                reason: "Checkout needs Casey",
              },
            },
      ),
    });
    await grid();
    const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain("Reason: Checkout needs Casey");
    expect(menu.textContent).toContain("Checkout 25% from Mar 2027");
  });

  it("says each of a row's drafts in its menu, only the months it changes, and why each was rejected, naming its work", async () => {
    const rejected = (reason: string) => ({
      state: "rejected" as const,
      reason,
      madeBy: "Fictional Manager",
      madeAt: null,
    });
    const both = onSearch({
      action: "deleted",
      months: {},
      ...rejected("Search is done"),
    });
    open(approves, {
      ...both,
      allocations: both.allocations.map((allocation) =>
        allocation.id === "a-1"
          ? {
              ...allocation,
              draft: {
                action: "changed" as const,
                // A quarter in March, then none from April, a month early
                months: { "2027-03": 25, "2027-04": null },
                ...rejected("Checkout needs more"),
              },
            }
          : allocation,
      ),
    });
    await grid();
    const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain(
      "Reason: Checkout: Checkout needs more; Search: Search is done",
    );
    expect(menu.textContent).toContain(
      "Checkout 25% in Mar 2027; 0% in Apr 2027, by Fictional Manager",
    );
    expect(menu.textContent).toContain("Search taken off");
  });

  it("is read again once decided, so the grid shows the decision", async () => {
    open();
    const reads = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/allocations")
        .length;
    await chooseRowAction("Casey Fictional", "Approve Checkout's draft…");
    const before = reads();
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" }),
    );
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
  });

  it("is decided from its row alone, leaving out a rejected draft beside it", async () => {
    open(
      approves,
      onSearch({
        action: "changed",
        state: "rejected",
        months: { "2027-03": 50 },
        madeBy: "Fictional Manager",
        madeAt: null,
      }),
    );
    await chooseRowAction("Casey Fictional", "Approve Checkout's draft…");
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" }),
    );
    await waitFor(() => {
      expect(
        bodyOf(vi.mocked(fetch), "POST", "/api/drafts/approval"),
      ).toMatchObject([{ records: [caseyOnCheckout] }]);
    });
  });

  it("isn't approved from its row by its own maker, whose role needs another approver", async () => {
    open(approves, {
      ...drafted,
      allocations: drafted.allocations.map((allocation) =>
        allocation.draft === undefined
          ? allocation
          : {
              ...allocation,
              draft: { ...allocation.draft, needsOtherApprover: true },
            },
      ),
    });
    await grid();
    const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    expect(
      (
        await screen.findByRole("menuitem", {
          name: "Approve Checkout's draft…",
        })
      ).getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("is decided only from its own row, grouped by what each is allocated to, and counted once", async () => {
    open(
      [...approves, "confidential:view", "configuration:view"],
      onSearch({
        action: "changed",
        state: "waiting",
        months: { "2027-03": 50 },
        madeBy: "Fictional Manager",
        madeAt: null,
      }),
      "?grouping=allocated-to",
    );
    await grid();
    const menu = await openDraftMenu();
    expect(
      within(menu).getByRole("menuitem", { name: "Approve 2 drafts…" }),
    ).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    const checkout = screen
      .getAllByText("Casey Fictional")
      .map((name) => name.closest("tr") as HTMLElement)
      .find((row) => row.textContent.includes("Checkout"));
    const [more] = within(checkout as HTMLElement).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: "Approve Checkout's draft…",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Approve 1 draft?" }),
    ).toBeTruthy();
  });

  it("is counted once in the Draft menu, though its person has a row under each feature team", async () => {
    open(
      approves,
      {
        ...drafted,
        allocations: [
          ...drafted.allocations,
          {
            id: "a-4",
            personId: "p-avery",
            plannedHireId: null,
            featureId: "f-checkout",
            activityId: null,
            months: { "2027-03": 50 },
            draft: {
              action: "changed",
              state: "waiting",
              months: { "2027-03": 25 },
              madeBy: "Fictional Manager",
              madeAt: null,
            },
          },
        ],
      },
      "?grouping=feature-team",
    );
    await grid();
    expect(screen.getAllByText("Avery Fictional").length).toBeGreaterThan(1);
    const menu = await openDraftMenu();
    expect(
      within(menu).getByRole("menuitem", { name: "Approve 2 drafts…" }),
    ).toBeTruthy();
  });

  it("taking work off is decided from its row with drafts applied", async () => {
    open(
      approves,
      {
        ...drafted,
        allocations: drafted.allocations.map((allocation) =>
          allocation.draft === undefined
            ? allocation
            : {
                ...allocation,
                draft: { ...allocation.draft, action: "deleted", months: {} },
              },
        ),
      },
      "?show=drafts",
    );
    await chooseRowAction("Casey Fictional", "Approve Checkout's draft…");
    expect(
      await screen.findByRole("dialog", { name: "Approve 1 draft?" }),
    ).toBeTruthy();
  });

  it("is left out of the Draft menu where its person has no row shown", async () => {
    open(approves, {
      ...drafted,
      allocations: [
        ...drafted.allocations,
        {
          id: "a-5",
          personId: "p-gone",
          plannedHireId: null,
          featureId: "f-checkout",
          activityId: null,
          months: { "2027-03": 50 },
          draft: {
            action: "changed",
            state: "waiting",
            months: { "2027-03": 25 },
            madeBy: "Fictional Manager",
            madeAt: null,
          },
        },
      ],
    });
    await grid();
    await userEvent.click(
      within(await openDraftMenu()).getByRole("menuitem", {
        name: "Approve 1 draft…",
      }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    expect(
      within(dialog).getByText("Casey Fictional on Checkout"),
    ).toBeTruthy();
  });

  it.each(["Approve", "Reject"])(
    "is decided from its details' ⋯ with %s, for a role that allocates too",
    async (choice) => {
      open([...approves, "allocations:edit", "plan:view"]);
      await grid();
      const [line] = await screen.findAllByRole("button", {
        name: "Show details of Checkout",
      });
      await userEvent.click(line as HTMLElement);
      const panel = await screen.findByRole("region", {
        name: "Casey Fictional: Checkout",
      });
      await userEvent.click(
        within(panel).getByRole("button", {
          name: "Actions for Casey Fictional: Checkout",
        }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: `${choice} draft…` }),
      );
      expect(
        await screen.findByRole("dialog", { name: `${choice} 1 draft?` }),
      ).toBeTruthy();
    },
  );

  it("isn't offered from a row's menu to a role that doesn't approve allocations", async () => {
    open(seesAllocations);
    await grid();
    expect(
      within(rowOf("Casey Fictional")).queryByRole("button", {
        name: "Actions for Casey Fictional",
      }),
    ).toBeNull();
  });

  it("isn't offered from the details to a role that allocates but doesn't approve allocations", async () => {
    open([...seesAllocations, "allocations:edit", "plan:view"]);
    await grid();
    const [line] = await screen.findAllByRole("button", {
      name: "Show details of Checkout",
    });
    await userEvent.click(line as HTMLElement);
    const panel = await screen.findByRole("region", {
      name: "Casey Fictional: Checkout",
    });
    expect(
      within(panel).queryByRole("button", {
        name: "Actions for Casey Fictional: Checkout",
      }),
    ).toBeNull();
  });
});
