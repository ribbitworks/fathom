// SPDX-License-Identifier: Apache-2.0

// Tests for taking work off someone in a month outside their employment, in its cell on Capacity's
// People and in a work's month on Features, with the server's responses simulated.

import type { Allocations, TeamMonths } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tipAttribute } from "./table-tips.tsx";
import {
  allocations,
  editor,
  focusCell,
  linesOf,
  noEditorIn,
  openAllocations,
  seesAllocations,
  sentChanges,
} from "./test-capacity.tsx";
import { fictionalTeamMonths, gridNow, monthsUrl } from "./test-support.tsx";

const [caseysWork, testersWork] = allocations.allocations as [
  Allocations["allocations"][number],
  Allocations["allocations"][number],
];

const waiting = {
  action: "changed" as const,
  state: "waiting" as const,
  madeBy: "Engineering Manager",
  madeAt: null,
};

// Casey leaves after April and Avery starts in June, each with Checkout running on outside their
// employment; the planned hire expected in April has it from March.
const outside: Allocations = {
  ...allocations,
  allocations: [
    { ...caseysWork, months: { "2027-03": 50 } },
    {
      ...caseysWork,
      id: "a-avery",
      personId: "p-avery",
      months: { "2027-04": 100 },
    },
    { ...testersWork, months: { "2027-03": 100 } },
  ],
};
const monthsFrom = (first: string) =>
  fictionalTeamMonths.months.filter((month) => month >= first);
const employment: Record<string, string[]> = {
  "p-casey": monthsFrom("2027-05"),
  "p-avery": fictionalTeamMonths.months.filter((month) => month < "2027-06"),
};
const teamMonths: TeamMonths = {
  ...fictionalTeamMonths,
  people: fictionalTeamMonths.people.map((person) => ({
    ...person,
    outside: employment[person.id] ?? [],
  })),
};

const openOutside = async ({
  search = "",
  data = outside,
  permissions = [...seesAllocations, "allocations:edit"],
  shown = "Allocations by month",
}: {
  search?: string;
  data?: Allocations;
  permissions?: readonly string[];
  // The grid's name, which shows once the page is read.
  shown?: string;
} = {}) => {
  openAllocations(search, {
    permissions,
    allocationsAnswer: () => Response.json(data),
    more: {
      [monthsUrl]: () => Response.json(teamMonths),
      "POST /api/allocations/change-sets": () =>
        Response.json({ changeSetId: crypto.randomUUID() }),
    },
  });
  await screen.findByRole("grid", { name: shown });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("A month outside someone's employment that holds work", () => {
  it.each([
    {
      who: "someone who has left",
      row: "p-casey",
      title: "Casey Fictional, May 2027",
      from: "2027-05",
      tip: "Not employed this month",
      line: "Checkout50%",
      holder: { personId: "p-casey" },
    },
    {
      who: "someone yet to start",
      row: "p-avery",
      title: "Avery Fictional, Apr 2027",
      from: "2027-04",
      tip: "Not employed this month",
      line: "Checkout100%",
      holder: { personId: "p-avery" },
    },
    {
      who: "a planned hire not yet expected",
      row: "h-tester",
      title: "Payments tester, Mar 2027",
      from: "2027-03",
      tip: "Can't join before Apr 2027",
      line: "Checkout100%",
      holder: { plannedHireId: "h-tester" },
    },
  ])(
    "takes work off $who, still shaded and saying why nothing can be added",
    async ({ row, title, from, tip, line, holder }) => {
      await openOutside();
      const cell = focusCell(row, from);
      expect(cell.hasAttribute("data-shaded")).toBe(true);
      expect(cell.getAttribute(tipAttribute)).toBe(tip);
      expect(cell.hasAttribute("aria-readonly")).toBe(false);
      await userEvent.keyboard("{Enter}");
      const lines = await editor(title);
      expect(linesOf(lines)).toEqual([line]);
      expect(
        within(lines).getByRole("combobox", { name: `Change ${title}` }),
      ).toBe(within(lines).getByPlaceholderText(tip));
      await userEvent.keyboard("{Delete}{Enter}");
      await waitFor(() => {
        expect(sentChanges()).toEqual([
          {
            changes: [
              { ...holder, featureId: "f-checkout", percentage: null, from },
            ],
          },
        ]);
      });
    },
  );

  it("changes no share and finds no work, whatever is typed, saving nothing", async () => {
    await openOutside();
    focusCell("p-casey", "2027-05");
    await userEvent.keyboard("7");
    const lines = await editor("Casey Fictional, May 2027");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    await userEvent.keyboard("2");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    expect(within(lines).getByRole("status").textContent).toBe(
      "Not employed this month",
    );
    await userEvent.keyboard("{ArrowDown}check");
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "",
    );
    expect(within(lines).queryByText("No matches")).toBeNull();
    // Down and a click on the box stay on the last line, so Delete still ends it.
    await userEvent.click(within(lines).getByRole("combobox"));
    await userEvent.keyboard("{Delete}");
    expect(linesOf(lines)).toEqual(["CheckoutEnds"]);
    await userEvent.keyboard("{Delete}{Enter}");
    expect(screen.queryByRole("group", { name: /May 2027/u })).toBeNull();
    expect(sentChanges()).toEqual([]);
  });

  it("opens on its lines from a letter typed", async () => {
    await openOutside();
    focusCell("p-casey", "2027-05");
    await userEvent.keyboard("c");
    const lines = await editor("Casey Fictional, May 2027");
    const input = within(lines).getByRole<HTMLInputElement>("combobox");
    expect(input.value).toBe("");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      within(lines).getByRole("option").id,
    );
  });

  it("takes off work a private change put there over a waiting draft", async () => {
    await openOutside({
      data: {
        ...outside,
        allocations: [
          {
            ...caseysWork,
            months: { "2027-03": 50 },
            draft: {
              ...waiting,
              months: { "2027-03": 75 },
              unpublished: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: { months: { "2027-03": 25 } },
                changed: ["months"],
                changedBy: { months: "Engineering Manager" },
              },
            },
          },
        ],
      },
    });
    focusCell("p-casey", "2027-05");
    await userEvent.keyboard("{F2}");
    expect(linesOf(await editor("Casey Fictional, May 2027"))).toEqual([
      "Checkout75%",
    ]);
    await userEvent.keyboard("{Delete}{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-casey",
              featureId: "f-checkout",
              percentage: null,
              from: "2027-05",
            },
          ],
        },
      ]);
    });
  });

  it.each([
    {
      why: "once a draft takes its last work off",
      data: {
        ...outside,
        allocations: [
          {
            ...caseysWork,
            months: { "2027-03": 50 },
            draft: {
              ...waiting,
              months: { "2027-03": 50, "2027-05": null },
            },
          },
        ],
      },
    },
    { why: "with nothing in it", data: { ...outside, allocations: [] } },
    { why: "under Live only", search: "?show=live" },
    { why: "to a role that doesn't allocate", permissions: seesAllocations },
  ])("opens nothing $why", async ({ data, search, permissions }) => {
    await openOutside({
      ...(data && { data }),
      ...(search && { search }),
      ...(permissions && { permissions }),
    });
    const cell = focusCell("p-casey", "2027-05");
    expect(cell.getAttribute("aria-readonly")).toBe("true");
    expect(cell.getAttribute(tipAttribute)).toBe("Not employed this month");
    await userEvent.keyboard("{Enter}");
    await noEditorIn("p-casey", "2027-05");
  });

  it("stays read only before the current month", async () => {
    await openOutside({
      data: {
        ...outside,
        allocations: [{ ...testersWork, months: { "2027-01": 100 } }],
      },
    });
    const cell = focusCell("h-tester", "2027-02");
    expect(cell.getAttribute(tipAttribute)).toBe(
      "Past months can't be changed.",
    );
    await userEvent.keyboard("{Enter}");
    await noEditorIn("h-tester", "2027-02");
  });
});

describe("A line of someone outside their employment in a work's month", () => {
  it("can only be ended, saying why, while the month's other lines change", async () => {
    // Given Checkout in May, after Casey leaves and before Avery starts, with the planned hire
    // expected since April
    await openOutside({
      search: "?mode=features",
      shown: "Features by month",
    });
    focusCell("f-checkout", "2027-05");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Checkout, May 2027");
    const empty = within(lines).getByRole("combobox");

    // When a share is typed on Avery's line
    await userEvent.keyboard("7");

    // Then it stays, and the empty line says why
    expect(linesOf(lines)).toEqual([
      "Avery Fictional100%",
      "Casey Fictional50%",
      "Payments tester100%",
    ]);
    expect(within(lines).getByRole("status").textContent).toBe(
      "Not employed this month",
    );
    expect(empty.getAttribute("placeholder")).toBe("Not employed this month");

    // When the planned hire's share changes and Casey's line is ended
    await userEvent.keyboard("{ArrowDown}{ArrowDown}5");
    expect(empty.getAttribute("placeholder")).toBe("Add person");
    await userEvent.keyboard("{ArrowUp}{Delete}{Enter}");

    // Then both are saved together
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-casey",
              featureId: "f-checkout",
              percentage: null,
              from: "2027-05",
            },
            {
              plannedHireId: "h-tester",
              featureId: "f-checkout",
              percentage: 50,
              from: "2027-05",
            },
          ],
        },
      ]);
    });
  });

  it("keeps a share typed on the cell off a first line that can only be ended", async () => {
    // Given Checkout in May, whose first line, Avery's, is before they start
    await openOutside({
      search: "?mode=features",
      shown: "Features by month",
    });
    focusCell("f-checkout", "2027-05");

    // When a share is typed on the cell
    await userEvent.keyboard("75");

    // Then nothing changes, nothing is found, and the empty line says why
    const lines = await editor("Checkout, May 2027");
    const empty = within(lines).getByRole<HTMLInputElement>("combobox");
    expect(linesOf(lines)).toEqual([
      "Avery Fictional100%",
      "Casey Fictional50%",
      "Payments tester100%",
    ]);
    expect(empty.value).toBe("");
    expect(empty.getAttribute("placeholder")).toBe("Not employed this month");
    expect(within(lines).getByRole("status").textContent).toBe(
      "Not employed this month",
    );

    // And Enter saves nothing
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("group", { name: /May 2027/u })).toBeNull();
    expect(sentChanges()).toEqual([]);
  });
});
