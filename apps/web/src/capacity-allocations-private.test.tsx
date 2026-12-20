// SPDX-License-Identifier: Apache-2.0

// Tests for Capacity's Allocations under the user's private change over another's waiting draft:
// the private row, the waiting draft's row, then Live.

import type { Allocations } from "@fathom/shared";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { gridNow, recordCell, rowActions } from "./test-support.tsx";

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
  const allocates = [...seesAllocations, "allocations:edit", "plan:view"];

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

  // Casey's allocation to Checkout with the user's private change making the months given over a
  // waiting draft making those given.
  const overShared = (
    own: Record<string, number | null>,
    shared: Record<string, number | null>,
  ): Allocations => ({
    ...overWaiting,
    allocations: overWaiting.allocations.map((allocation) =>
      allocation.draft?.shared === undefined
        ? allocation
        : {
            ...allocation,
            draft: {
              ...allocation.draft,
              months: own,
              shared: {
                ...allocation.draft.shared,
                fields: { months: shared },
              },
            },
          },
    ),
  });
  const privateDotIn = (month: string) =>
    recordCell("p-casey", month)?.querySelector('[class*="privateMark"]') ??
    null;

  it("marks a month the private change puts back as it is live, which the waiting draft changes", async () => {
    // Given a waiting draft making March and April 70%, and the user's private change putting April
    // back to its live 50%
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overShared(
            { "2027-03": 70, "2027-04": 50, "2027-05": null },
            { "2027-03": 70, "2027-04": 70, "2027-05": null },
          ),
        ),
    });
    await grid();

    // Then April on the private row is marked as the private change's
    expect(privateDotIn("2027-04")).not.toBeNull();
  });

  it("marks a month the private change empties, which only the waiting draft fills", async () => {
    // Given a waiting draft carrying Checkout on into May, and the user's private change ending it
    // after April again
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(
          overShared(
            { "2027-03": 70, "2027-04": 70, "2027-05": null },
            { "2027-03": 70, "2027-04": 70, "2027-05": 70, "2027-06": null },
          ),
        ),
    });
    await grid();

    // Then May on the private row shows the line it takes off, marked as the private change's
    expect([
      recordCell("p-casey", "2027-05")?.textContent.includes("Checkout"),
      privateDotIn("2027-05"),
    ]).toEqual([true, expect.anything()]);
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

  // Casey's allocation to Checkout, live as given, with the user's private change taking back a
  // waiting draft that makes it 70% from March.
  const takingBack = (
    live: Allocations["allocations"][number]["months"],
    action: "created" | "changed" | "deleted",
    submitted: Record<string, number | null> = { "2027-03": 70 },
  ): Allocations => {
    const over = overPublished(live, {
      action,
      state: "waiting",
      // A removal holds the months it takes off.
      months: action === "deleted" ? live : submitted,
    });
    return {
      ...over,
      allocations: over.allocations.map(({ draft, ...allocation }) => ({
        ...allocation,
        ...(draft === undefined
          ? {}
          : {
              draft: {
                ...draft,
                action: draft.shared === undefined ? draft.action : "changed",
                months: live,
                takesBack: true,
              },
            }),
      })),
    };
  };

  const marksIn = (month: string) => {
    const cell = recordCell("p-casey", month);
    return {
      struck: cell?.querySelector('[class*="struck"]')?.textContent,
      private: cell?.querySelector('[class*="privateMark"]') != null,
    };
  };

  it("strikes through a new allocation the private change clears, with its mark, as any other cleared", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () => Response.json(takingBack({}, "created")),
    });
    await grid();

    expect(marksIn("2027-03")).toEqual({
      struck: expect.stringContaining("70%") as string,
      private: true,
    });
    expect(caseyRows().slice(0, 2)).toEqual([
      [false, ["70%", "70%"]],
      [true, ["70%", "70%"]],
    ]);
    const user = userEvent.setup();
    await user.click(rowActions("Casey Fictional"));
    expect((await screen.findByRole("menu")).textContent).toContain(
      "Checkout 0% from Mar 2027",
    );
  });

  it("leaves out a new allocation the private change clears with drafts applied", async () => {
    openAllocations("?show=drafts", {
      allocationsAnswer: () => Response.json(takingBack({}, "created")),
    });
    await grid();

    expect(caseyRows()[0]).toEqual([false, undefined]);
  });

  it("marks the months the private change sets back to live", async () => {
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json(takingBack({ "2027-03": 50 }, "changed")),
    });
    await grid();

    expect(marksIn("2027-03")).toEqual({ struck: undefined, private: true });
    expect(caseyRows().map(([, percentages]) => percentages)).toEqual([
      ["50%", "50%"],
      ["70%", "70%"],
      ["50%", "50%"],
    ]);
  });

  it("marks the months of an allocation the private change puts back over its drafted removal", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () =>
        Response.json(takingBack({ "2027-03": 50 }, "deleted")),
    });
    await grid();

    expect(marksIn("2027-03")).toEqual({ struck: undefined, private: true });
    await userEvent.click(rowActions("Casey Fictional"));
    expect((await screen.findByRole("menu")).textContent).toContain(
      "Checkout 50% from Mar 2027",
    );
  });

  // The marks in the Months of Checkout's details, opened from Casey's row.
  const detailsMarks = async () => {
    const user = userEvent.setup();
    await user.click(rowActions("Casey Fictional"));
    await user.click(
      await screen.findByRole("menuitem", { name: "Show details of Checkout" }),
    );
    const months = within(
      await screen.findByRole("region", { name: "Casey Fictional: Checkout" }),
    ).getByRole("region", { name: "Months" });
    return {
      words: months.textContent,
      private: months.querySelectorAll('[class*="privateMark"]').length,
    };
  };

  it("marks the months set back in the allocation's details", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () =>
        Response.json(takingBack({ "2027-03": 50 }, "changed")),
    });
    await grid();

    expect(await detailsMarks()).toEqual({
      words: expect.stringContaining("From Mar 2027, 50%") as string,
      private: 1,
    });
  });

  it("marks the run a private change ends again where the submitted draft kept it going", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () =>
        Response.json(
          takingBack({ "2027-03": 70, "2027-05": null }, "changed"),
        ),
    });
    await grid();

    expect(await detailsMarks()).toEqual({
      words: expect.stringContaining("Mar 2027 to Apr 2027, 70%") as string,
      private: 1,
    });
  });

  it("marks on a line of its own a run taken off with a gap before it", async () => {
    const live = { "2027-03": 50, "2027-05": null } as const;
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () =>
        Response.json(takingBack(live, "changed", { ...live, "2027-07": 70 })),
    });
    await grid();

    expect(await detailsMarks()).toEqual({
      words: expect.stringMatching(
        /Mar 2027 to Apr 2027, 50%, Draft: set back/u,
      ) as string,
      private: 1,
    });
  });

  it("shows a cleared new allocation's months as dots alone in its details", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () => Response.json(takingBack({}, "created")),
    });
    await grid();

    const marks = await detailsMarks();
    expect(marks.private).toBe(1);
    expect(marks.words).toContain(", live, empty");
    expect(marks.words).not.toContain("None");
  });

  it("says a new allocation has no months once its open details show Live only", async () => {
    openAllocations("", {
      permissions: allocates,
      allocationsAnswer: () => Response.json(takingBack({}, "created")),
    });
    await grid();
    await detailsMarks();

    await userEvent.click(
      screen.getByRole("button", { name: "Draft: Drafts & Live" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Live only" }),
    );

    const panel = await screen.findByRole("region", {
      name: "Casey Fictional: Checkout",
    });
    const none = within(panel).getByText("None");
    const dot = none.parentElement?.querySelector("[data-tip]");
    expect(dot?.getAttribute("data-tip")).toMatch(/^Live\. /u);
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
