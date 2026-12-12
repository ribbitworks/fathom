// SPDX-License-Identifier: Apache-2.0

// Tests for Capacity's Allocations under the user's private change over another's waiting draft:
// the private row, the waiting draft's row, then Live.

import type { Allocations } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allocations, grid, openAllocations } from "./test-capacity.tsx";
import { gridNow, recordCell } from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Casey on Checkout at 50% in March and April 2027, whose waiting draft makes it 70%, and the
// user's private change over it making April 60%.
const overWaiting: Allocations = {
  ...allocations,
  allocations: allocations.allocations.map((allocation) =>
    allocation.id === "a-1"
      ? {
          ...allocation,
          draft: {
            action: "changed" as const,
            state: "waiting" as const,
            months: { "2027-03": 70, "2027-04": 60, "2027-05": null },
            madeBy: "Engineering Operations Manager",
            madeAt: null,
            unpublished: true,
            shared: {
              action: "changed" as const,
              state: "waiting" as const,
              fields: { months: { "2027-03": 70, "2027-05": null } },
              changed: ["months"],
              changedBy: { months: "Engineering Manager" },
            },
          },
        }
      : allocation,
  ),
};

// Casey's allocation to Checkout, live as given, with the user's private change making March 40%
// over a published draft as given.
const overPublished = (
  live: Allocations["allocations"][number]["months"],
  shared: {
    action: "created" | "changed" | "deleted";
    state: "waiting" | "rejected";
    months: Record<string, number | null>;
  },
): Allocations => ({
  ...allocations,
  allocations: [
    ...allocations.allocations.filter(({ id }) => id !== "a-1"),
    {
      ...(allocations.allocations[0] as Allocations["allocations"][number]),
      months: live,
      draft: {
        action: shared.action === "created" ? "created" : "changed",
        state: "waiting",
        months: { "2027-03": 40 },
        madeBy: "Engineering Operations Manager",
        madeAt: null,
        unpublished: true,
        shared: {
          action: shared.action,
          state: shared.state,
          fields: { months: shared.months },
          changed: ["months"],
          changedBy: { months: "Engineering Manager" },
        },
      },
    },
  ],
});

// Casey's rows, in order, by the percentages each shows.
const caseyRows = () => {
  const [own] = screen
    .getAllByText("Casey Fictional")
    .map((name) => name.closest("tr") as HTMLElement)
    .filter((row) => row.getAttribute("aria-hidden") === null);
  const rows = [
    own,
    own?.nextElementSibling,
    own?.nextElementSibling?.nextElementSibling,
  ];
  return rows.map((row) => [
    row?.className.includes("sharedRow") === true,
    // A line's own percentage, not an Over or Under figure or a total.
    row?.textContent.match(/(?<![\u2212+\d])(?<!Total )\d+%/gu)?.slice(0, 2),
  ]);
};

describe("Allocations under a private change over a waiting draft", () => {
  it("shows the private row, then the waiting draft's row as it makes the months, then Live", async () => {
    openAllocations("", {
      allocationsAnswer: () => Response.json(overWaiting),
    });
    await grid();

    expect(caseyRows()).toEqual([
      [false, ["70%", "60%"]],
      [true, ["70%", "70%"]],
      [false, ["50%", "50%"]],
    ]);
  });

  it("marks March on the private row with the waiting draft's dot, which the private change leaves", async () => {
    openAllocations("", {
      allocationsAnswer: () => Response.json(overWaiting),
    });
    await grid();

    const dotIn = (month: string) =>
      ["draftMark", "privateMark"].find(
        (mark) =>
          recordCell("p-casey", month)?.querySelector(`[class*="${mark}"]`) !=
          null,
      );
    expect([dotIn("2027-03"), dotIn("2027-04")]).toEqual([
      "draftMark",
      "privateMark",
    ]);
  });

  it("tints no cell of the private row, and tints the months the waiting draft changes on its row", async () => {
    openAllocations("", {
      allocationsAnswer: () => Response.json(overWaiting),
    });
    await grid();

    const own = recordCell("p-casey", "2027-03") as HTMLTableCellElement;
    const waiting = (
      own.closest("tr")?.nextElementSibling as HTMLTableRowElement
    ).cells[own.cellIndex];
    expect(
      [own, waiting].map((cell) => cell?.className.includes("draftCell")),
    ).toEqual([false, true]);
  });

  it("shows a rejected published draft's row as rejected, as it makes the months", async () => {
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overPublished(
            { "2027-03": 50 },
            { action: "changed", state: "rejected", months: { "2027-03": 70 } },
          ),
        ),
    });
    await grid();

    const waitingRow = (
      recordCell("p-casey", "2027-03")?.closest("tr") as HTMLElement
    ).nextElementSibling as HTMLElement;
    expect([
      caseyRows().map(([, percentages]) => percentages),
      waitingRow.className.includes("rejectedRow"),
    ]).toEqual([
      [
        ["40%", "40%"],
        ["70%", "70%"],
        ["50%", "50%"],
      ],
      true,
    ]);
  });

  it("shows a published draft adding the allocation, with nothing on the Live row", async () => {
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overPublished(
            {},
            { action: "created", state: "waiting", months: { "2027-03": 70 } },
          ),
        ),
    });
    await grid();

    expect(caseyRows().map(([, percentages]) => percentages)).toEqual([
      ["40%", "40%"],
      ["70%", "70%"],
      undefined,
    ]);
  });

  it("shows a published draft removing the allocation, struck through on its row", async () => {
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overPublished(
            { "2027-03": 50 },
            { action: "deleted", state: "waiting", months: { "2027-03": 50 } },
          ),
        ),
    });
    await grid();

    const waitingRow = (
      recordCell("p-casey", "2027-03")?.closest("tr") as HTMLElement
    ).nextElementSibling as HTMLElement;
    expect([
      caseyRows().map(([, percentages]) => percentages),
      waitingRow.querySelector('[class*="struck"]')?.textContent,
    ]).toEqual([
      [
        ["40%", "40%"],
        ["50%", "50%"],
        ["50%", "50%"],
      ],
      expect.stringContaining("50%"),
    ]);
  });

  it("shows the waiting draft's row and Live alone where the private change leaves every month as that draft has it", async () => {
    // Given the private change making March on 40%, as the waiting draft does
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overPublished(
            { "2027-03": 50, "2027-04": 50 },
            {
              action: "changed",
              state: "waiting",
              months: { "2027-03": 40 },
            },
          ),
        ),
    });
    await grid();

    // Then Casey has the waiting draft's row, unmarked as private, then Live
    expect([
      caseyRows().slice(0, 2),
      recordCell("p-casey", "2027-03")?.querySelector('[class*="privateMark"]'),
    ]).toEqual([
      [
        [false, ["40%", "40%"]],
        [false, ["50%", "50%"]],
      ],
      null,
    ]);
  });

  it("shows the live row alone under Live only", async () => {
    openAllocations("?show=live", {
      allocationsAnswer: () => Response.json(overWaiting),
    });
    await grid();

    expect([
      document.querySelector('[class*="sharedRow"]'),
      caseyRows()[0],
    ]).toEqual([null, [false, ["50%", "50%"]]]);
  });

  it("shows the private row alone with drafts applied", async () => {
    openAllocations("?show=drafts", {
      allocationsAnswer: () => Response.json(overWaiting),
    });
    await grid();

    expect(document.querySelector('[class*="sharedRow"]')).toBeNull();
  });
});
