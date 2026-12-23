// SPDX-License-Identifier: Apache-2.0

// Tests for New allocation: the work it offers, what it asks for, and the form itself, refusing
// what's missing and saving a whole change.

import { MantineProvider } from "@mantine/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  allocationRequest,
  matchTaken,
  NewAllocationPanel,
  workLoadProblem,
  workNeeded,
  type WorkOption,
  type WorkRead,
  workOptions,
} from "./allocate-panel.tsx";
import { monthNeeded, monthProblem } from "./day-input.tsx";
import { testTheme, detailValue } from "./test-support.tsx";

const person = "10000000-0000-4000-8000-000000000001";
const feature = "20000000-0000-4000-8000-000000000001";
const activity = "30000000-0000-4000-8000-000000000001";

const works: WorkOption[] = [
  {
    value: feature,
    label: "Offline Sync",
    description: "Payments",
    team: "Payments",
    group: "Features",
    kind: "featureId",
  },
  {
    value: activity,
    label: "Hardening",
    description: "Release 4, Payments",
    team: "Payments",
    group: "Activities",
    kind: "activityId",
  },
];

describe("workOptions", () => {
  it("offers features then activities, each by its feature team, an activity by its release or project first, leaving out those only drafted to be added", () => {
    expect(
      workOptions({
        features: [
          { id: feature, name: "Offline Sync", featureTeamId: "t1" },
          {
            id: "f2",
            name: "Drafted",
            featureTeamId: null,
            draft: { action: "created" },
          },
          { id: "f3", name: "Teamless", featureTeamId: null },
        ],
        activities: [
          {
            id: activity,
            name: "Hardening",
            featureTeamId: "t1",
            releaseId: "r1",
            projectId: null,
          },
          {
            id: "a2",
            name: "Discovery",
            featureTeamId: null,
            releaseId: null,
            projectId: "p1",
          },
        ],
        featureTeams: [{ id: "t1", name: "Payments" }],
        owners: [
          { id: "r1", name: "Release 4" },
          { id: "p1", name: "P-2001 Crane Control" },
        ],
      }),
    ).toEqual([
      { ...works[0] },
      {
        value: "f3",
        label: "Teamless",
        description: "",
        group: "Features",
        kind: "featureId",
      },
      { ...works[1] },
      {
        value: "a2",
        label: "Discovery",
        description: "P-2001 Crane Control",
        group: "Activities",
        kind: "activityId",
      },
    ]);
  });
});

describe("allocationRequest", () => {
  const entered = {
    work: feature,
    percentage: 50,
    from: "2027-03",
    to: undefined,
    typedFrom: true,
    typedTo: false,
  };

  it("asks for the change the form holds, by person or planned hire and work", () => {
    expect(
      allocationRequest({ name: "Avery", personId: person }, works, entered),
    ).toEqual({
      change: {
        personId: person,
        featureId: feature,
        percentage: 50,
        from: "2027-03",
      },
    });
    expect(
      allocationRequest({ name: "Hire", plannedHireId: person }, works, {
        ...entered,
        work: activity,
        to: "2027-05",
      }),
    ).toEqual({
      change: {
        plannedHireId: person,
        activityId: activity,
        percentage: 50,
        from: "2027-03",
        to: "2027-05",
      },
    });
  });

  it("names the work needed, a month missing or half typed, and a last month before the first", () => {
    const allocated = { name: "Avery", personId: person };
    expect(
      allocationRequest(allocated, works, { ...entered, work: null }),
    ).toEqual({ problems: { work: workNeeded } });
    expect(
      allocationRequest(allocated, works, {
        ...entered,
        from: undefined,
        typedFrom: false,
      }),
    ).toEqual({ problems: { from: monthNeeded } });
    expect(
      allocationRequest(allocated, works, { ...entered, from: undefined }),
    ).toEqual({ problems: { from: monthProblem } });
    expect(
      allocationRequest(allocated, works, {
        ...entered,
        typedTo: true,
        to: undefined,
      }),
    ).toEqual({ problems: { to: monthProblem } });
    expect(
      allocationRequest(allocated, works, { ...entered, to: "2027-01" }),
    ).toEqual({
      problems: { to: "The last month can't be before the first month." },
    });
  });

  it("refuses work already allocated at the share and months asked, which would change nothing", () => {
    const allocated = { name: "Avery", personId: person };
    // From January, naming the month its run starts, not the one asked
    const held = new Map([[feature, { "2027-01": 50, "2027-09": 50 }]]);
    expect(allocationRequest(allocated, works, entered, held)).toEqual({
      problems: {
        work: "Already allocated to Offline Sync at 50% from Jan 2027",
      },
    });
    // Another share, or months it doesn't hold, change it
    expect(
      allocationRequest(allocated, works, { ...entered, percentage: 25 }, held),
    ).toHaveProperty("change");
    expect(
      allocationRequest(
        allocated,
        works,
        entered,
        new Map([[feature, { "2027-01": 50, "2027-04": null }]]),
      ),
    ).toHaveProperty("change");
  });
});

describe("matchTaken", () => {
  // A drawn list of matches, the one at the place given highlighted, and the first turned off.
  function list(highlighted?: number) {
    const drawn = document.createElement("div");
    drawn.id = "work-list";
    for (const [place, name] of [
      "Turned off",
      "Hardening",
      "Discovery",
    ].entries()) {
      const option = document.createElement("div");
      option.setAttribute("data-combobox-option", "");
      if (place === 0) option.setAttribute("data-combobox-disabled", "");
      if (place === highlighted)
        option.setAttribute("data-combobox-selected", "");
      option.textContent = name;
      drawn.append(option);
    }
    document.body.replaceChildren(drawn);
  }

  it("takes the match highlighted", () => {
    list(2);
    expect(matchTaken("work-list")?.textContent).toBe("Discovery");
  });

  it("takes the first match that can be chosen with none highlighted", () => {
    list();
    expect(matchTaken("work-list")?.textContent).toBe("Hardening");
  });

  it("takes none from a list not drawn", () => {
    document.body.replaceChildren();
    expect(matchTaken("work-list")).toBeUndefined();
  });
});

describe("NewAllocationPanel", () => {
  const panel = (offered: WorkRead, onAllocate = vi.fn()) => (
    <MantineProvider theme={testTheme}>
      <NewAllocationPanel
        panelId="new-allocation"
        allocated={{ name: "Avery Fictional", personId: person }}
        from="2027-03"
        works={offered}
        narrow={false}
        saving={false}
        onAllocate={onAllocate}
        onEntered={vi.fn()}
        onCancel={vi.fn()}
      />
    </MantineProvider>
  );
  const open = (offered: WorkRead = works) => {
    const onAllocate = vi.fn();
    render(panel(offered, onAllocate));
    return onAllocate;
  };

  it("shows Work loading until the work is read, then the field, with the cursor in it", async () => {
    // Given the panel opened before the work is read
    const { rerender } = render(panel("loading"));
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
    expect(screen.queryByRole("combobox", { name: "Work" })).toBeNull();

    // When the work is read
    rerender(panel(works));

    // Then Work offers it, with the cursor there
    const work = await screen.findByRole("combobox", { name: "Work" });
    await waitFor(() => {
      expect(document.activeElement).toBe(work);
    });
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  });

  it("says under Work when the work couldn't be read", () => {
    open("failed");
    expect(screen.getByText(workLoadProblem)).toBeDefined();
  });

  it("names the person and starts from the month given, at 100%", async () => {
    open();
    expect(detailValue("Person")).toBe("Avery Fictional");
    expect(screen.getByLabelText<HTMLInputElement>("From").value).toBe(
      "2027-03",
    );
    expect(
      screen.getByRole<HTMLInputElement>("radio", { name: "100%" }).checked,
    ).toBe(true);
    const [work] = screen.getAllByLabelText("Work");
    await waitFor(() => {
      expect(document.activeElement).toBe(work);
    });
  });

  it("takes a From month typed in place of the one it opened with", async () => {
    open();
    const from = screen.getByLabelText<HTMLInputElement>("From");
    await userEvent.clear(from);
    await userEvent.type(from, "202706");
    expect(from.value).toBe("2027-06");
  });

  it("refuses Add with no work, sending nothing", async () => {
    const onAllocate = open();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText(workNeeded)).toBeDefined();
    expect(onAllocate).not.toHaveBeenCalled();
  });

  it("leaves out a heading with no work under it", async () => {
    open(works.filter(({ group }) => group === "Features"));
    const [work] = screen.getAllByLabelText("Work");
    await userEvent.click(work as HTMLElement);
    expect(await screen.findByText("Features")).toBeDefined();
    expect(screen.queryByText("Activities")).toBeNull();
  });

  it("picks the first match of a name pasted in Work with Enter", async () => {
    open();
    const work = screen.getByRole("combobox", { name: "Work" });
    act(() => {
      work.focus();
    });
    await userEvent.paste("Harden");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect((work as HTMLInputElement).value).toBe("Hardening");
    });
  });

  it("picks the match highlighted in Work with Enter, rather than the first", async () => {
    open();
    const work = screen.getByRole("combobox", { name: "Work" });
    await userEvent.type(work, "in{ArrowDown}");
    await waitFor(() => {
      expect(
        screen
          .getByRole("option", { name: /^Hardening/u })
          .hasAttribute("data-combobox-selected"),
      ).toBe(true);
    });
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect((work as HTMLInputElement).value).toBe("Hardening");
    });
  });

  it("picks the first match typed in Work with Enter, then adds on Enter in From", async () => {
    const onAllocate = open();
    const work = screen.getByRole("combobox", { name: "Work" });
    await userEvent.type(work, "Hard{Enter}");
    expect((work as HTMLInputElement).value).toBe("Hardening");
    await userEvent.type(screen.getByLabelText("From"), "{Enter}");
    await waitFor(() => {
      expect(onAllocate).toHaveBeenCalledWith(
        {
          personId: person,
          activityId: activity,
          percentage: 100,
          from: "2027-03",
        },
        expect.any(Function),
      );
    });
  });
});
