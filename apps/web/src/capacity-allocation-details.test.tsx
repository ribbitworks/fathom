// SPDX-License-Identifier: Apache-2.0

// Tests for an allocation's details on Capacity's Allocations, with the server's responses
// simulated: opened from a click on its line or the row's menu, for a role that allocates, and its
// Change and End forms, stacked under it, each saving a draft at once.

import { act, screen, waitFor, within } from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Allocations } from "@fathom/shared";
import {
  address,
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import {
  activity,
  choices,
  feature,
  plan,
  teamId,
} from "./test-projects-page.tsx";
import {
  bodyOf,
  fictionalTeamMonths,
  gridNow,
  monthsUrl,
  recordCell,
} from "./test-support.tsx";

// Casey's allocated work in the fictional allocations, as the plan lists it.
const checkout = {
  ...feature("Checkout", null),
  id: "f-checkout",
  featureTeamId: teamId,
};
const offlineSync = { ...feature("Offline Sync", null), id: "f-sync" };
const hardening = activity({
  id: "act-hardening",
  name: "Hardening",
  releaseId: "30000000-0000-4000-8000-000000000001",
});
const allocates = [...seesAllocations, "allocations:edit", "plan:view"];

const waiting = {
  state: "waiting" as const,
  madeBy: "Engineering Manager",
  madeAt: null,
};

// Beside Casey on Checkout: Payments tester drafted onto Hardening from April; Casey on Hardening
// since last year; Casey on Offline Sync last year, ended; and Casey on work no longer in the plan,
// drafted to be taken off.
const more: Allocations = {
  ...allocations,
  allocations: [
    allocations.allocations[0] as Allocations["allocations"][number],
    {
      id: "a-hardening",
      personId: null,
      plannedHireId: "h-tester",
      featureId: null,
      activityId: "act-hardening",
      months: {},
      draft: { ...waiting, action: "created", months: { "2027-04": 50 } },
    },
    {
      id: "a-casey-hardening",
      personId: "p-casey",
      plannedHireId: null,
      featureId: null,
      activityId: "act-hardening",
      months: { "2026-06": 75 },
    },
    {
      id: "a-sync",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-sync",
      activityId: null,
      months: { "2026-06": 25, "2026-09": null },
    },
    {
      id: "a-gone",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-gone",
      activityId: null,
      months: { "2027-01": 25 },
      draft: { ...waiting, action: "deleted", months: {} },
    },
  ],
  features: [
    ...allocations.features,
    {
      id: "f-sync",
      name: "Offline Sync",
      meaning: "in-progress",
      colour: null,
    },
    {
      id: "f-gone",
      name: "Retired Work",
      meaning: "in-progress",
      colour: null,
    },
  ],
  activities: [
    {
      id: "act-hardening",
      name: "Hardening",
      meaning: "in-progress",
      colour: null,
    },
  ],
};

const open = (
  permissions: readonly string[] = allocates,
  {
    answer = allocations,
    saved = () => Response.json({ changeSetId: crypto.randomUUID() }),
    search = "",
    months = () => Response.json(fictionalTeamMonths),
    projects = () =>
      Response.json(
        plan({
          features: [checkout, offlineSync],
          activities: [hardening],
        }),
      ),
  }: {
    answer?: Allocations;
    saved?: () => Response | Promise<Response>;
    search?: string;
    // The plan's work to allocate to, as the server answers it.
    projects?: () => Response | Promise<Response>;
    // People's months, as the server answers them.
    months?: () => Response | Promise<Response>;
  } = {},
) =>
  openAllocations(search, {
    permissions,
    allocationsAnswer: () => Response.json(answer),
    more: {
      "GET /api/projects": projects,
      [monthsUrl]: months,
      "GET /api/projects/choices": choices,
      "GET /api/release-streams": noStreams,
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "PUT /api/last-views/capacity": () => new Response(null, { status: 204 }),
      "POST /api/allocations/changes": saved,
    },
  });

const rowOf = (name: string) =>
  screen.getAllByText(name)[0]?.closest("tr") as HTMLElement;

const details = "Casey Fictional: Checkout";

// An allocation's details from its row's menu.
async function fromMenu(name: string, work: string) {
  await grid();
  const [more] = within(rowOf(name)).getAllByRole("button", {
    name: `Actions for ${name}`,
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(
    await screen.findByRole("menuitem", { name: `Show details of ${work}` }),
  );
  return screen.findByRole("region", { name: `${name}: ${work}` });
}

// Casey's Checkout details, from a click on the line in the current month.
async function openDetails() {
  await grid();
  const [line] = await screen.findAllByRole("button", {
    name: "Show details of Checkout",
  });
  await userEvent.click(line as HTMLElement);
  return screen.findByRole("region", { name: details });
}

const sent = () => bodyOf(vi.mocked(fetch), "POST", "/api/allocations/changes");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("An allocation's details", () => {
  it("opens from a click on its line, naming the person, the work and its months", async () => {
    open();
    const panel = within(await openDetails());
    expect(panel.getByText("Mar 2027 to Apr 2027, 50%")).toBeTruthy();
    expect(panel.getByText("Fictional Team")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Change" })).toBeTruthy();
    expect(panel.getByRole("button", { name: "End" })).toBeTruthy();
  });

  it("opens the user's private change from the line of a row drawn as the waiting draft it repeats", async () => {
    // Given Casey's private change making Checkout 40% from March, as another's waiting draft does
    const repeated = {
      action: "changed" as const,
      state: "waiting" as const,
      months: { "2027-03": 40 },
    };
    open(allocates, {
      answer: {
        ...allocations,
        allocations: allocations.allocations.map((allocation) =>
          allocation.id === "a-1"
            ? {
                ...allocation,
                draft: {
                  ...repeated,
                  madeBy: "Engineering Operations Manager",
                  madeAt: null,
                  unpublished: true,
                  shared: {
                    action: repeated.action,
                    state: repeated.state,
                    fields: { months: repeated.months },
                    changed: ["months"],
                  },
                },
              }
            : allocation,
        ),
      },
    });

    // Then its line opens Checkout's details, at the share the private change gives
    const panel = within(await openDetails());
    expect(panel.getAllByText(/40%/u).length).toBeGreaterThan(0);
  });

  it("offers no Change or End until the work to allocate to is read", async () => {
    open(allocates, { projects: () => new Promise<Response>(() => undefined) });
    const panel = within(await openDetails());
    expect(panel.getByText("Mar 2027 to Apr 2027, 50%")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Change" })).toBeNull();
    expect(panel.queryByText("Fictional Team")).toBeNull();
  });

  it("opens from the row's menu", async () => {
    open();
    expect(await fromMenu("Casey Fictional", "Checkout")).toBeTruthy();
  });

  it("isn't opened by a role that doesn't allocate", async () => {
    open(seesAllocations);
    await grid();
    expect(
      screen.queryByRole("button", { name: "Show details of Checkout" }),
    ).toBeNull();
  });

  it("changes the run in force from the current month, and goes back to the details once saved", async () => {
    // Given Casey's Checkout details, with Change open on its run
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const form = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(form.queryByLabelText("Work")).toBeNull();
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe("2027-03");
    expect(form.getByLabelText<HTMLInputElement>("To (optional)").value).toBe(
      "2027-04",
    );

    // When 25% is saved
    await userEvent.click(form.getByText("25%"));
    await userEvent.click(form.getByRole("button", { name: "Save" }));

    // Then the run's change is sent, and the form closes, leaving the details, with focus on Change
    await waitFor(() => {
      expect(sent()).toEqual([
        {
          personId: "p-casey",
          featureId: "f-checkout",
          percentage: 25,
          from: "2027-03",
          to: "2027-04",
        },
      ]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "Change allocation" }),
      ).toBeNull();
    });
    expect(screen.getByRole("region", { name: details })).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        panel.getByRole("button", { name: "Change" }),
      );
    });
  });

  it("ends after the last month given", async () => {
    // Given End open from Casey's Checkout details
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const form = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    expect(form.getByLabelText<HTMLInputElement>("Last month").value).toBe(
      "2027-03",
    );

    // When ended with March its last month
    await userEvent.click(form.getByRole("button", { name: "End" }));

    // Then it stops from April
    await waitFor(() => {
      expect(sent()).toEqual([
        {
          personId: "p-casey",
          featureId: "f-checkout",
          percentage: null,
          from: "2027-04",
        },
      ]);
    });
  });

  it("closes Change and End with Cancel, focus going back to the button that opened each", async () => {
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "Change allocation" }),
      ).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(
        panel.getByRole("button", { name: "Change" }),
      );
    });
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "End allocation" }),
      ).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(
        panel.getByRole("button", { name: "End" }),
      );
    });
  });

  it("closes from its ×, focus going back to the line's cell", async () => {
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: /^Close/u }));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: details })).toBeNull();
    });
    expect(document.activeElement?.closest("td")).toBe(
      recordCell("p-casey", "2027-03"),
    );
  });

  it("closes from its ×, focus going back to the row it was opened from", async () => {
    open();
    const panel = within(await fromMenu("Casey Fictional", "Checkout"));
    await userEvent.click(panel.getByRole("button", { name: /^Close/u }));
    await waitFor(() => {
      expect(rowOf("Casey Fictional").contains(document.activeElement)).toBe(
        true,
      );
    });
  });

  it("keeps the cursor where it's typed in Change", async () => {
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const form = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    // Choosing a share redraws the page, which once put the cursor back in From
    await userEvent.click(form.getByText("25%"));
    await userEvent.keyboard("{ArrowRight}");
    expect(
      form.getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
    ).toBe(true);
    expect(document.activeElement).toBe(
      form.getByRole("radio", { name: "50%" }),
    );
  });

  it("opens Change afresh once its changes are discarded for Change itself", async () => {
    // Given 25% chosen in Change
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "Change allocation" }),
      ).getByText("25%"),
    );

    // When Change is chosen again, and the changes discarded
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Discard changes to the allocation?",
        }),
      ).getByRole("button", { name: "Discard" }),
    );

    // Then it opens on the run's share again
    await waitFor(() => {
      expect(
        within(
          screen.getByRole("region", { name: "Change allocation" }),
        ).getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
      ).toBe(true);
    });
  });

  it("asks before Change is left with a share chosen, and opens afresh once discarded", async () => {
    // Given 25% chosen in Change
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const form = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    await userEvent.click(form.getByText("25%"));

    // When it's cancelled, and the changes discarded
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    const question = await screen.findByRole("dialog", {
      name: "Discard changes to the allocation?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Discard" }),
    );

    // Then Change opens again on the run's share
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const again = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(
      again.getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
    ).toBe(true);
  });

  it("asks before End is left with its month changed, and opens End afresh once discarded", async () => {
    // Given another month typed in End
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const form = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    await userEvent.clear(form.getByLabelText("Last month"));
    await userEvent.type(form.getByLabelText("Last month"), "202704");

    // When Change is chosen, and End's month discarded
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Discard changes to the allocation?",
        }),
      ).getByRole("button", { name: "Discard" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "Change allocation" }),
      ).getByRole("button", { name: "Cancel" }),
    );

    // Then Cancel asked nothing, and End opens again on the current month
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /^Discard/u })).toBeNull();
    });
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    expect(
      within(
        await screen.findByRole("region", { name: "End allocation" }),
      ).getByLabelText<HTMLInputElement>("Last month").value,
    ).toBe(gridNow.slice(0, 7));
  });

  it("asks for End's last month, and shows the server's refusal of it under it", async () => {
    // Given End open, its month emptied
    open(allocates, {
      saved: () =>
        Response.json(
          {
            error: "Choose a month before Casey Fictional leaves",
            field: "to",
          },
          { status: 400 },
        ),
    });
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const form = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    await userEvent.clear(form.getByLabelText("Last month"));

    // When ended, then ended again with a month the server refuses
    await userEvent.click(form.getByRole("button", { name: "End" }));
    expect(await form.findByText("Month needed")).toBeTruthy();
    await userEvent.type(form.getByLabelText("Last month"), "202704");
    await userEvent.click(form.getByRole("button", { name: "End" }));

    // Then the refusal shows under it, and the form stays open
    expect(
      await form.findByText("Choose a month before Casey Fictional leaves"),
    ).toBeTruthy();
  });

  it("shows a planned hire's draft, with no live months, changing from the run's first month and ending its activity", async () => {
    open(allocates, { answer: more });
    const panel = within(await fromMenu("Payments tester", "Hardening"));
    expect(panel.getByText("From Apr 2027, 50%")).toBeTruthy();
    expect(panel.getByText(", empty")).toBeTruthy();

    // Change opens from April, the run not yet started
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const change = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(change.getByLabelText<HTMLInputElement>("From").value).toBe(
      "2027-04",
    );
    await userEvent.click(change.getByRole("button", { name: "Cancel" }));

    // End stops the hire's activity
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const end = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    await userEvent.click(end.getByRole("button", { name: "End" }));
    await waitFor(() => {
      expect(sent()).toEqual([
        {
          plannedHireId: "h-tester",
          activityId: "act-hardening",
          percentage: null,
          from: "2027-04",
        },
      ]);
    });
  });

  it("changes an ended allocation on its last run, as it was", async () => {
    open(allocates, { answer: more });
    const panel = within(await fromMenu("Casey Fictional", "Offline Sync"));
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const change = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(change.getByLabelText<HTMLInputElement>("From").value).toBe(
      "2026-06",
    );
    expect(change.getByLabelText<HTMLInputElement>("To (optional)").value).toBe(
      "2026-08",
    );
  });

  it("lists no months, and offers no Change, for work a draft takes off that's no longer in the plan", async () => {
    open(allocates, { answer: more });
    const panel = within(await fromMenu("Casey Fictional", "Retired Work"));
    expect(panel.getByText("Live: From Jan 2027, 25%")).toBeTruthy();
    expect(panel.queryByText("From Jan 2027, 25%")).toBeNull();
    expect(panel.queryByRole("button", { name: "Change" })).toBeNull();
  });

  it("changes a run under way from the current month", async () => {
    open(allocates, { answer: more });
    const panel = within(await fromMenu("Casey Fictional", "Hardening"));
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const change = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(change.getByLabelText<HTMLInputElement>("From").value).toBe(
      gridNow.slice(0, 7),
    );
    expect(change.getByLabelText<HTMLInputElement>("To (optional)").value).toBe(
      "",
    );
  });

  it("closes once the allocation is gone, such as when the server no longer sends it", async () => {
    // Given Casey's Checkout details, the server about to send no allocations
    const answer: Allocations = { ...allocations };
    const sent = answer.allocations;
    open(allocates, { answer });
    const panel = within(await openDetails());
    answer.allocations = [];

    // When it's ended, and the allocations read again
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "End allocation" }),
      ).getByRole("button", { name: "End" }),
    );

    // Then the details close, focus going back to the line's cell
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: details })).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement?.closest("td")).toBe(
        recordCell("p-casey", "2027-03"),
      );
    });

    // And once the server sends it again and it's read, they stay closed
    answer.allocations = sent;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    expect(
      await within(rowOf("Casey Fictional")).findAllByText("Checkout"),
    ).not.toHaveLength(0);
    expect(screen.queryByRole("region", { name: details })).toBeNull();
  });

  it("can't be left while a change saves", async () => {
    // Given End saving, the server not yet answering
    let answer: ((response: Response) => void) | undefined;
    open(allocates, {
      saved: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "End allocation" }),
      ).getByRole("button", { name: "End" }),
    );

    // When the details' × is chosen
    await userEvent.click(panel.getByRole("button", { name: /^Close/u }));

    // Then they stay, Change waiting, until the change is saved
    expect(screen.getByRole("region", { name: details })).toBeTruthy();
    expect(
      panel.getByRole<HTMLButtonElement>("button", { name: "Change" }).disabled,
    ).toBe(true);
    answer?.(Response.json({ changeSetId: crypto.randomUUID() }));
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "End allocation" }),
      ).toBeNull();
    });
  });

  it("shows the live months alone under Live only", async () => {
    open(allocates, { answer: more, search: "?show=live" });
    const panel = within(await fromMenu("Casey Fictional", "Retired Work"));
    expect(panel.getByText("From Jan 2027, 25%")).toBeTruthy();
    expect(panel.queryByText(/^Live:/u)).toBeNull();
  });

  describe("with Checkout's draft rejected", () => {
    const rejected: Allocations = {
      ...allocations,
      allocations: [
        {
          ...(allocations.allocations[0] as Allocations["allocations"][number]),
          draft: {
            ...waiting,
            state: "rejected",
            action: "changed",
            months: { "2027-03": 25, "2027-05": null },
          },
        },
      ],
    };

    it("shows the draft under Drafts & Live, as the grid does, with the live months under it", async () => {
      open(allocates, { answer: rejected });
      const panel = within(await fromMenu("Casey Fictional", "Checkout"));
      expect(panel.getByText("Mar 2027 to Apr 2027, 25%")).toBeTruthy();
      expect(panel.getByText("Live: Mar 2027 to Apr 2027, 50%")).toBeTruthy();
    });

    it("shows the live months under Drafts, which leaves a rejected draft out", async () => {
      open(allocates, { answer: rejected, search: "?show=drafts" });
      const panel = within(await fromMenu("Casey Fictional", "Checkout"));
      expect(panel.getByText("Mar 2027 to Apr 2027, 50%")).toBeTruthy();
      expect(panel.queryByText(/^Live:/u)).toBeNull();
    });
  });

  it("refuses New allocation of work Casey already has at that share", async () => {
    // Given New allocation from Casey's menu, from March
    open();
    await grid();
    const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
      name: "Actions for Casey Fictional",
    });
    await userEvent.click(more as HTMLElement);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "New allocation" }),
    );
    const form = within(
      await screen.findByRole("region", { name: "New allocation" }),
    );

    // When Checkout is added at 50% until April, as Casey has it
    await userEvent.click(form.getByLabelText("Work"));
    await userEvent.click(
      await screen.findByRole("option", { name: /Checkout/u }),
    );
    await userEvent.click(form.getByText("50%"));
    await userEvent.type(form.getByLabelText("To (optional)"), "202704");
    await userEvent.click(form.getByRole("button", { name: "Add" }));

    // Then Work names it as already allocated, and nothing is sent
    expect(
      await form.findByText(
        "Already allocated to Checkout at 50% from Mar 2027",
      ),
    ).toBeTruthy();
    expect(sent()).toEqual([]);
  });

  describe("in the address", () => {
    it("is kept there once opened, and closed by Back", async () => {
      const history = open();
      await openDetails();
      expect(address(history)).toContain("open=a-1");
      act(() => {
        history.back();
      });
      await waitFor(() => {
        expect(screen.queryByRole("region", { name: details })).toBeNull();
      });
    });

    it("is taken out of the address by New allocation, which opens in their place", async () => {
      const history = open();
      await openDetails();
      const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
        name: "Actions for Casey Fictional",
      });
      await userEvent.click(more as HTMLElement);
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "New allocation" }),
      );
      expect(
        await screen.findByRole("region", { name: "New allocation" }),
      ).toBeTruthy();
      await waitFor(() => {
        expect(address(history)).not.toContain("open=");
      });
    });

    it("opens from an address naming it", async () => {
      open(allocates, { search: "?open=a-1" });
      expect(await screen.findByRole("region", { name: details })).toBeTruthy();
    });

    it("opens from an address naming it though people's months arrive after the allocations, as from the Drafts page", async () => {
      open(allocates, {
        search: "?open=a-1",
        months: () =>
          new Promise((done) => {
            setTimeout(() => {
              done(Response.json(fictionalTeamMonths));
            }, 200);
          }),
      });
      expect(await screen.findByRole("region", { name: details })).toBeTruthy();
    });

    it("is left out of the address once it names none the reader sees", async () => {
      const history = open(allocates, { search: "?open=a-gone" });
      await grid();
      await waitFor(() => {
        expect(address(history)).not.toContain("open=");
      });
    });
  });
});
