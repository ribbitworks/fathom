// SPDX-License-Identifier: Apache-2.0

// Tests for the Capacity page's Allocations tab kept to some rows: those over or under, and those
// allocated to a feature chosen.

import type { Allocations } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  address,
  allocations,
  chart,
  featureTeams,
  grid,
  openAllocations,
  seesAllocations,
  session,
} from "./test-capacity.tsx";
import {
  fictionalTeamMonths,
  gridNow,
  monthsUrl,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import { anyMonthKey } from "./team-months.tsx";
import { unseenFeatureChoice } from "./allocation-rows.ts";

const rowOf = (name: string) =>
  screen.getByText(name).closest("tr") as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Allocations kept to those over or under", () => {
  // Avery is over in April, on Checkout and Billing, and not allocated in March and from May; Casey
  // is under in March; Blair, and the planned hire from April, have a whole month throughout.
  const avery = (featureId: string, at: number) => ({
    id: `a-avery-${String(at)}`,
    personId: "p-avery",
    plannedHireId: null,
    featureId,
    activityId: null,
    months: { "2027-04": 75, "2027-05": null },
  });
  const loads = () =>
    Response.json({
      allocations: [
        ...allocations.allocations,
        avery("f-checkout", 0),
        avery("f-billing", 1),
        {
          id: "a-blair",
          personId: "p-blair",
          plannedHireId: null,
          featureId: "f-checkout",
          activityId: null,
          months: { "2027-03": 100 },
        },
      ],
      features: [
        ...allocations.features,
        {
          id: "f-billing",
          name: "Billing",
          meaning: "in-progress",
          colour: null,
        },
      ],
      activities: [],
    } satisfies Allocations);

  it("keeps only the row over in a month from the current one on once Over is chosen, keeping it in the address", async () => {
    // Given Allocations, with Avery alone over
    const history = openAllocations("", { allocationsAnswer: loads });
    await grid();

    // When Over is chosen in the Views menu
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Over (1)" }),
    );

    // Then Avery alone shows, without the person under or the planned hire, and the address keeps
    // the choice
    await waitFor(() => {
      expect(screen.queryByText("Casey Fictional")).toBeNull();
    });
    expect(screen.queryByText("Payments tester")).toBeNull();
    expect(rowOf("Avery Fictional")).toBeDefined();
    expect(address(history)).toContain("over=shown");
  });

  it("keeps each feature's row of someone over in all, though no one feature takes them over, grouped by what each is allocated to", async () => {
    // Given Avery over in April on two features, three quarters on each, grouped by feature
    openAllocations("?grouping=allocated-to&over=shown", {
      allocationsAnswer: loads,
    });
    await grid();

    // Then each of Avery's rows stays, and no one else's
    expect(screen.getAllByText("Avery Fictional")).toHaveLength(2);
    expect(screen.queryByText("Casey Fictional")).toBeNull();
  });

  it("keeps the rows of someone over as the grouping moves to what each is allocated to and back", async () => {
    // Given Allocations with Over chosen, Avery alone over in all
    openAllocations("?over=shown", { allocationsAnswer: loads });
    await grid();

    // When it's grouped by what each is allocated to
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /Allocated to/u }),
    );

    // Then each of Avery's rows shows, and no one else's
    await waitFor(() => {
      expect(screen.getAllByText("Avery Fictional")).toHaveLength(2);
    });
    expect(screen.queryByText("Casey Fictional")).toBeNull();

    // And once the grouping is taken off, Avery's one row shows again
    await userEvent.click(
      screen.getByRole("button", { name: "Group by: Allocated to" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "None" }),
    );
    await waitFor(() => {
      expect(screen.getAllByText("Avery Fictional")).toHaveLength(1);
    });
    expect(screen.queryByText("Casey Fictional")).toBeNull();
  });

  it("opens on the rows under or not allocated, as the address keeps them, leaving out a whole month", async () => {
    openAllocations("?under=shown", { allocationsAnswer: loads });
    await grid();

    await userEvent.click(
      screen.getByRole("button", { name: "Views, changed" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Under (2), chosen" }),
    ).toBeDefined();
    expect(rowOf("Casey Fictional")).toBeDefined();
    expect(
      screen.queryByText("Blair Fictional", { selector: "td *" }),
    ).toBeNull();
  });

  it("keeps every row on Features, which has no such choices", async () => {
    openAllocations("?mode=features&over=shown", {
      allocationsAnswer: loads,
    });

    await screen.findByRole("grid", { name: "Features by month" });
    expect(await screen.findByText("Checkout")).toBeDefined();
  });
});

describe("Allocations kept to what someone is allocated to", () => {
  // Casey and the planned hire each on a feature the role can't read.
  const onUnseen = (first: string, second: string) => () => {
    const unseen = (id: string) => ({
      id,
      name: "A feature",
      meaning: "in-progress" as const,
      colour: null,
      unseen: true as const,
    });
    return Response.json({
      allocations: [
        { ...allocations.allocations[0], featureId: first },
        { ...allocations.allocations[1], featureId: second },
      ],
      features: [unseen(first), unseen(second)],
      activities: [],
    });
  };

  it("offers features the role can't read as one choice, keeping everyone on any of them", async () => {
    const history = openAllocations("", {
      allocationsAnswer: onUnseen("f-hidden-1", "f-hidden-2"),
    });
    await grid();

    // When the one choice for them is chosen from the Allocations button
    await userEvent.click(screen.getByRole("button", { name: "Allocations" }));
    const filter = await screen.findByRole("dialog", {
      name: "Filter Allocated to",
    });
    const choices = within(filter).getAllByRole("checkbox", {
      name: "A feature",
    });
    expect(choices).toHaveLength(1);
    await userEvent.click(choices[0] as HTMLElement);

    // Then both stay, and nobody else, and the address keeps the one choice
    await waitFor(() => {
      expect(screen.queryByText("Avery Fictional")).toBeNull();
    });
    expect(rowOf("Casey Fictional")).toBeDefined();
    expect(rowOf("Payments tester")).toBeDefined();
    expect(address(history)).toContain(unseenFeatureChoice);
  });

  it("keeps a filter on features the role can't read, whichever such features there are", async () => {
    // Given the one choice kept in the address, and other hidden features than when it was chosen
    openAllocations(
      `?filters=${JSON.stringify({ [anyMonthKey]: { any: [unseenFeatureChoice] } })}`,
      { allocationsAnswer: onUnseen("f-hidden-3", "f-hidden-4") },
    );
    await grid();

    // Then everyone on any of them stays, and nobody else
    await waitFor(() => {
      expect(screen.queryByText("Avery Fictional")).toBeNull();
    });
    expect(rowOf("Casey Fictional")).toBeDefined();
    expect(rowOf("Payments tester")).toBeDefined();
    expect(
      screen.getByText(/^Allocated to:/).closest(".mantine-Pill-root")
        ?.textContent,
    ).toBe("Allocated to: A feature");
  });

  it("keeps the rows on a feature chosen from the Allocations button, in any month, keeping it in the address", async () => {
    // Given Allocations, with Casey and the planned hire on Checkout
    const history = openAllocations();
    await grid();

    // When Checkout is chosen from the Allocations button
    await userEvent.click(screen.getByRole("button", { name: "Allocations" }));
    const filter = await screen.findByRole("dialog", {
      name: "Filter Allocated to",
    });
    await userEvent.click(
      within(filter).getByRole("checkbox", { name: "Checkout" }),
    );

    // Then only they show, the pill names the filter, and the address keeps it
    await waitFor(() => {
      expect(screen.queryByText("Avery Fictional")).toBeNull();
    });
    expect(rowOf("Casey Fictional")).toBeDefined();
    expect(rowOf("Payments tester")).toBeDefined();
    expect(
      screen.getByText(/^Allocated to:/).closest(".mantine-Pill-root")
        ?.textContent,
    ).toBe("Allocated to: Checkout");
    expect(address(history)).toContain(anyMonthKey);

    // And Save view names the filter among what the view includes
    await userEvent.click(
      screen.getByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Save view…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    expect(within(dialog).getByText("Allocated to: Checkout")).toBeDefined();
  });

  it("applies a saved view keeping a feature, reading as unchanged", async () => {
    // Given a saved view kept to Checkout
    const saved = {
      id: "00000000-0000-4000-8000-0000000000a4",
      name: "On Checkout",
      scope: "shared",
      definition: { filters: { [anyMonthKey]: { any: ["f-checkout"] } } },
      canChange: true,
      canShare: true,
    };
    serverAnswers({
      "GET /api/session": session(seesAllocations),
      [monthsUrl]: () => Response.json(fictionalTeamMonths),
      "GET /api/allocations": () => Response.json(allocations),
      "GET /api/org-chart": () => Response.json(chart),
      "GET /api/feature-teams": () => Response.json(featureTeams),
      "GET /api/views/capacity": () => Response.json([saved]),
    });
    renderApp("/capacity?mode=people");
    await grid();

    // When it is chosen in the Views menu
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^On Checkout/u }),
    );

    // Then the rows are kept to Checkout, under the view's own name
    await waitFor(() => {
      expect(screen.queryByText("Avery Fictional")).toBeNull();
    });
    expect(
      screen.getByRole("button", { name: "Views: On Checkout" }),
    ).toBeDefined();
  });
});
