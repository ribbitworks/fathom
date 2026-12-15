// SPDX-License-Identifier: Apache-2.0

// Tests for work allocated outside someone's employment on Capacity's Allocations, with the
// server's responses simulated: each line's warning, the Warnings choice, and New allocation saying
// when a start is still to come.

import { type Allocations, monthsBetween } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  address,
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { partLineClass } from "./status-mark.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import { choices, plan } from "./test-projects-page.tsx";
import {
  detailValue,
  fictionalTeamMonths,
  gridNow,
  monthsUrl,
  recordCell,
} from "./test-support.tsx";

// The planned hire, expected in April 2027, allocated from February, before it.
const early: Allocations = {
  ...allocations,
  allocations: allocations.allocations.map((allocation) =>
    allocation.plannedHireId === "h-tester"
      ? { ...allocation, months: { "2027-02": 100 } }
      : allocation,
  ),
};

// Casey, with the months given outside employment.
const caseyOutside = (outside: string[]) => () =>
  Response.json({
    ...fictionalTeamMonths,
    people: fictionalTeamMonths.people.map((person) =>
      person.id === "p-casey" ? { ...person, outside } : person,
    ),
  });

// Casey, allocated to Checkout in March and April 2027, leaving after March.
const leavingCasey = caseyOutside(monthsBetween("2027-04", "2028-02"));

const rowOf = (name: string) =>
  screen.getAllByText(name)[0]?.closest("tr") as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("work allocated outside employment", () => {
  it("is kept in its month, dimmed, with Not started after its name and the first month in its tip", async () => {
    openAllocations("", { allocationsAnswer: () => Response.json(early) });
    await grid();
    const march = within(recordCell("h-tester", "2027-03") as HTMLElement);
    expect(march.getByText("Not started")).toBeTruthy();
    expect(march.getByText(", first month Apr 2027")).toBeTruthy();
    expect(
      march
        .getByText("Not started")
        .closest("[data-tip]")
        ?.getAttribute("data-tip"),
    ).toBe("Checkout. Not started: first month Apr 2027");
    // From the month it's expected, the line has no warning
    expect(
      within(recordCell("h-tester", "2027-04") as HTMLElement).queryByText(
        "Not started",
      ),
    ).toBeNull();
  });

  it("gives its name's dot room to hang back in each part that cuts it short", async () => {
    openAllocations("", { allocationsAnswer: () => Response.json(early) });
    await grid();
    const line = within(recordCell("h-tester", "2027-03") as HTMLElement)
      .getByText("Not started")
      .closest("[data-tip]") as HTMLElement;
    // The name's span, and the name inside it cut short before the warning
    expect(line.querySelectorAll(`.${String(partLineClass)}`)).toHaveLength(2);
  });

  it("says Left after the last month employed", async () => {
    openAllocations("", { more: { [monthsUrl]: leavingCasey } });
    await grid();
    const april = within(recordCell("p-casey", "2027-04") as HTMLElement);
    expect(april.getByText("Left")).toBeTruthy();
    expect(april.getByText(", last month Mar 2027")).toBeTruthy();
  });

  it("is what Warnings keeps the rows to, keeping the choice in the address", async () => {
    // Given Allocations, with the planned hire alone allocated before it's expected
    const history = openAllocations("", {
      allocationsAnswer: () => Response.json(early),
    });
    await grid();

    // When Warnings is chosen in the Views menu
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Warnings (1)" }),
    );

    // Then the planned hire alone shows, and the address keeps the choice
    await waitFor(() => {
      expect(screen.queryByText("Casey Fictional")).toBeNull();
    });
    expect(rowOf("Payments tester")).toBeTruthy();
    expect(address(history)).toContain("warnings=shown");
  });
});

// Opens New allocation for Casey from their row's menu, with their months as answered.
async function newAllocationFor(months: () => Response) {
  openAllocations("", {
    permissions: [...seesAllocations, "allocations:edit", "plan:view"],
    more: {
      [monthsUrl]: months,
      "GET /api/projects": () =>
        Response.json(plan({ features: [], activities: [] })),
      "GET /api/projects/choices": choices,
      "GET /api/release-streams": noStreams,
    },
  });
  await grid();
  const [more] = within(rowOf("Casey Fictional")).getAllByRole("button", {
    name: "Actions for Casey Fictional",
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "New allocation" }),
  );
  return screen.findByRole("region", { name: "New allocation" });
}

describe("New allocation", () => {
  it("says under Person when a planned hire is expected, still to come", async () => {
    openAllocations("", {
      permissions: [...seesAllocations, "allocations:edit", "plan:view"],
      more: {
        "GET /api/projects": () =>
          Response.json(plan({ features: [], activities: [] })),
        "GET /api/projects/choices": choices,
        "GET /api/release-streams": noStreams,
      },
    });
    await grid();
    const [more] = within(rowOf("Payments tester")).getAllByRole("button", {
      name: "Actions for Payments tester",
    });
    await userEvent.click(more as HTMLElement);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "New allocation" }),
    );
    const form = await screen.findByRole("region", { name: "New allocation" });
    expect(detailValue("Person", form)).toBe(
      "Payments testerExpected Apr 2027",
    );
  });

  it("says under Person the last month of someone leaving", async () => {
    const form = await newAllocationFor(leavingCasey);
    expect(detailValue("Person", form)).toBe(
      "Casey FictionalLast month Mar 2027",
    );
  });

  it("says under Person the month someone starts, still to come", async () => {
    const form = await newAllocationFor(
      caseyOutside(monthsBetween("2026-03", "2027-04")),
    );
    expect(detailValue("Person", form)).toBe("Casey FictionalStarts May 2027");
  });
});
