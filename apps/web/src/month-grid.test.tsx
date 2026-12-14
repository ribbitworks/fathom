// SPDX-License-Identifier: Apache-2.0

// Tests for the grid of months, as Capacity's People tab shows it: the strip of quarters moving it,
// the month it counts people in, and that month's heading.

import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MonthGrid,
  monthGridCount,
  peopleCounting,
  useViewMonths,
} from "./month-grid.tsx";
import type { SidePanel } from "./side-panel.tsx";
import { emptyView, type View } from "./table-view.ts";
import {
  type PersonMonths,
  readOnlyMonthActions,
  teamMonthRecords,
} from "./team-months.tsx";
import { grid as allocationsGrid, openAllocations } from "./test-capacity.tsx";
import { teamsTable } from "./test-month-grid.tsx";
import {
  fictionalTeamMonths,
  gridNow,
  noop,
  testTheme,
} from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the strip of quarters", () => {
  // Every column 100 pixels wide, the Person column frozen, in a table showing 400 pixels.
  const columnWidth = 100;
  const room = 400;
  const months = 27;

  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: columnWidth,
      left: 0,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(room);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(
      (months + 1) * columnWidth,
    );
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(
      columnWidth,
    );
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(
      function (this: HTMLElement) {
        const siblings = [...(this.parentElement?.children ?? [])];
        return siblings.indexOf(this) * columnWidth;
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const scroller = (grid: HTMLElement) => grid.parentElement as HTMLElement;
  // The grid opens with the month before the current one, the fourteenth, just after the Person
  // column, so the current month, the fifteenth, is second; another month is just after the Person
  // column when scrolled by its columns from there.
  const openedAt = 13;
  let opened = 0;
  const atMonth = (index: number) => opened + (index - openedAt) * columnWidth;
  const openStrip = async () => {
    openAllocations();
    const grid = await allocationsGrid();
    opened = scroller(grid).scrollLeft;
    return grid;
  };
  const quarter = (name: string) =>
    within(screen.getByRole("toolbar", { name: "Quarters" })).getByRole(
      "button",
      { name: (label) => label.startsWith(name) },
    );
  // The grid tells the strip it has scrolled, as a browser does.
  const scrolled = (grid: HTMLElement) => {
    fireEvent.scroll(scroller(grid));
  };

  it("opens with the month before the current one in view, the current quarter chosen, tinting the quarters on screen", async () => {
    const grid = await openStrip();

    expect(opened).toBeGreaterThan(0);
    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).toBe(
        "Q1 2027, in view, selected",
      );
    });
    expect(quarter("Q2 2027").getAttribute("aria-label")).toBe(
      "Q2 2027, in view",
    );
    expect(quarter("Q3 2027").getAttribute("aria-label")).toBe("Q3 2027");

    // Told it scrolled without moving, it keeps what it shows.
    scrolled(grid);
    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).toBe(
        "Q1 2027, in view, selected",
      );
    });
  });

  it("counts the people in the current month, second in view, and fills its heading", async () => {
    const grid = await openStrip();

    await waitFor(() => {
      expect(
        grid
          .querySelector('th[data-column="2027-03"]')
          ?.hasAttribute("data-counted"),
      ).toBe(true);
    });
    expect(screen.getByRole("status").textContent).toMatch(
      /^Mar 2027: \d+ (person|people)$/u,
    );
    expect(grid.querySelectorAll("th[data-counted]")).toHaveLength(1);
  });

  it("moves the count and the filled heading as the grid scrolls", async () => {
    const grid = await openStrip();

    scroller(grid).scrollLeft = atMonth(9);
    scrolled(grid);

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Nov 2026: /u);
    });
    expect(
      grid.querySelector("th[data-counted]")?.getAttribute("data-column"),
    ).toBe("2026-11");
  });

  it("scrolls a quarter chosen to just after the Person column, selected until the grid moves", async () => {
    const grid = await openStrip();

    await userEvent.click(quarter("Q4 2026"));
    scrolled(grid);

    expect(scroller(grid).scrollLeft).toBe(atMonth(8));
    await waitFor(() => {
      expect(quarter("Q4 2026").getAttribute("aria-label")).toBe(
        "Q4 2026, in view, selected",
      );
    });

    scroller(grid).scrollLeft = atMonth(10);
    scrolled(grid);

    await waitFor(() => {
      expect(quarter("Q4 2026").getAttribute("aria-label")).toBe(
        "Q4 2026, in view",
      );
    });
  });

  it("steps a quarter at a time from the month counted, and goes back to the current month with Today", async () => {
    const grid = await openStrip();
    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).toContain(
        "in view",
      );
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Previous quarter" }),
    );
    expect(scroller(grid).scrollLeft).toBe(atMonth(11));
    scrolled(grid);
    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).toContain(
        "selected",
      );
    });

    await userEvent.click(screen.getByRole("button", { name: "Next quarter" }));
    expect(scroller(grid).scrollLeft).toBe(atMonth(14));
    scrolled(grid);

    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(scroller(grid).scrollLeft).toBe(atMonth(13));
    scrolled(grid);
    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).toContain(
        "selected",
      );
    });
  });

  it("turns ‹ off at the first quarter, keeping focus on it, and › off at the last", async () => {
    // Given the grid at the current month, in Q1 2027
    const grid = await openStrip();
    const previous = () =>
      screen.getByRole("button", { name: "Previous quarter" });
    const next = () => screen.getByRole("button", { name: "Next quarter" });

    // When ‹ is pressed back to Q1 2026, the first quarter
    for (const step of [
      "Q1 2027",
      "Q4 2026",
      "Q3 2026",
      "Q2 2026",
      "Q1 2026",
    ]) {
      await userEvent.click(previous());
      scrolled(grid);
      await waitFor(() => {
        expect(quarter(step).getAttribute("aria-label")).toContain("selected");
      });
    }
    await userEvent.click(previous());

    // Then ‹ is turned off, still focused, and › only once the last quarter is chosen
    await waitFor(() => {
      expect(previous().getAttribute("aria-disabled")).toBe("true");
    });
    expect([
      previous().hasAttribute("disabled"),
      document.activeElement,
      next().getAttribute("aria-disabled"),
    ]).toEqual([false, previous(), null]);
    await userEvent.click(quarter("Q1 2028"));
    scrolled(grid);
    await waitFor(() => {
      expect(next().getAttribute("aria-disabled")).toBe("true");
    });
  });

  it("leaves the grid where it is when a turned off arrow is pressed", async () => {
    const grid = await openStrip();
    await userEvent.click(quarter("Q1 2028"));
    scrolled(grid);
    await waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Next quarter" })
          .getAttribute("aria-disabled"),
      ).toBe("true");
    });
    const left = scroller(grid).scrollLeft;

    await userEvent.click(screen.getByRole("button", { name: "Next quarter" }));

    expect(scroller(grid).scrollLeft).toBe(left);
  });

  it("keeps the count and the filled heading on the last quarter's first month, though the grid can't show it second", async () => {
    // Given a view wide enough for ten months
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      11 * columnWidth,
    );
    const grid = await openStrip();

    // When the last quarter is chosen, which the grid's end shows further along
    await userEvent.click(quarter("Q1 2028"));
    scrolled(grid);

    // Then its first month is the one counted, and its heading the one filled
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Jan 2028: /u);
    });
    expect(
      grid.querySelector("th[data-counted]")?.getAttribute("data-column"),
    ).toBe("2028-01");
    expect(quarter("Q1 2028").getAttribute("aria-label")).toContain("selected");
  });

  it("keeps the month counted when no month is wholly in view", async () => {
    const grid = await openStrip();

    scroller(grid).scrollLeft = 100_000;
    scrolled(grid);

    await waitFor(() => {
      expect(quarter("Q1 2027").getAttribute("aria-label")).not.toContain(
        "selected",
      );
    });
    expect(screen.getByRole("status").textContent).toMatch(/^Mar 2027: /u);
    expect(grid.querySelector("th[data-counted]")).toBeNull();
  });
});

type Opened = Parameters<typeof MonthGrid<PersonMonths>>[0];

// A grid opening as a page opens it, on the current month.
function OpenedGrid(props: Omit<Opened, "opening" | "counted">) {
  const { opening, counted } = useViewMonths({
    day: undefined,
    now: props.now,
    range: props.range,
    onApply: noop,
    onDay: noop,
  });
  return <MonthGrid {...props} opening={opening} counted={counted} />;
}

describe("a grid of months that doesn't hold today", () => {
  const savedViews = {
    views: [],
    unusable: [],
    applied: undefined,
    onApply: noop,
    onSave: noop,
    onRename: noop,
    onUpdate: noop,
    onDelete: noop,
    onDeleteUnusable: noop,
    onScope: noop,
    keptOn: () => undefined,
    keepsTime: false,
    timeChanged: () => false,
  };

  it("chooses no quarter, and counts the current month, before and after Today", async () => {
    // Given a grid of months years from today
    render(
      <MantineProvider theme={testTheme}>
        <OpenedGrid
          what="the months"
          reads={[]}
          table={teamsTable(fictionalTeamMonths, gridNow, undefined)}
          counting={peopleCounting}
          records={teamMonthRecords(fictionalTeamMonths)}
          actions={readOnlyMonthActions}
          canEdit={false}
          now={gridNow}
          range={{ from: "2030-01", to: "2030-12" }}
          view={emptyView}
          onView={noop}
          views={{ saved: savedViews, dialogs: null }}
        />
      </MantineProvider>,
    );
    const strip = await screen.findByRole("toolbar", { name: "Quarters" });

    // When Today is chosen
    await userEvent.click(screen.getByRole("button", { name: "Today" }));

    // Then no quarter is chosen, and the count is still the current month's
    expect(
      within(strip)
        .getAllByRole("button")
        .filter((quarter) =>
          quarter.getAttribute("aria-label")?.includes("selected"),
        ),
    ).toEqual([]);
    expect(screen.getByRole("status").textContent).toMatch(/^Mar 2027: /u);
  });
});

describe("the month a grid keeps in the address", () => {
  const range = { from: "2026-01", to: "2028-12" };
  // The grid's months as a page holds them, with the address's day given.
  const viewMonths = (onDay: (day: string | undefined) => void) =>
    renderHook(
      ({ day }: { day: string | undefined }) =>
        useViewMonths({ day, now: gridNow, range, onApply: noop, onDay }),
      { initialProps: { day: undefined as string | undefined } },
    );

  it("names the month counted, and none for the current month", () => {
    // Given a grid on the current month
    const onDay = vi.fn();
    const { result } = viewMonths(onDay);

    // When it counts a later month, then the current one again
    act(() => {
      result.current.counted.set("2027-08");
    });
    act(() => {
      result.current.counted.set("2027-03");
    });

    // Then the address names the later month, then no day
    expect(onDay.mock.calls).toEqual([["2027-08-01"], [undefined]]);
  });

  it("stays where it is when the address follows the month counted", () => {
    // Given a grid that has counted a later month
    const onDay = vi.fn();
    const { result, rerender } = viewMonths(onDay);
    act(() => {
      result.current.counted.set("2027-08");
    });

    // When the address names that month
    rerender({ day: "2027-08-01" });

    // Then the grid isn't moved
    expect(result.current.opening).toEqual({ month: "2027-03", applied: 0 });
  });

  it("stays where it is when the address catches up on an earlier month it counted", () => {
    // Given a grid that has counted one month, then a later one
    const onDay = vi.fn();
    const { result, rerender } = viewMonths(onDay);
    act(() => {
      result.current.counted.set("2027-08");
    });
    act(() => {
      result.current.counted.set("2027-10");
    });

    // When the address names the first, then the second
    rerender({ day: "2027-08-01" });
    rerender({ day: "2027-10-01" });

    // Then the grid isn't moved
    expect(result.current.opening).toEqual({ month: "2027-03", applied: 0 });
  });

  it("moves to a month the address asks for itself, without naming it again", () => {
    // Given a grid on the current month
    const onDay = vi.fn();
    const { result, rerender } = viewMonths(onDay);

    // When the address asks for a later month
    rerender({ day: "2027-11-01" });

    // Then the grid opens there, and the address isn't written
    expect(result.current.opening).toEqual({ month: "2027-11", applied: 1 });
    act(() => {
      result.current.counted.set("2027-11");
    });
    expect(onDay).not.toHaveBeenCalled();
  });
});

describe("a month grid's count", () => {
  // Someone who leaves after Dec 2026, someone staying, and a planned hire expected from Jan 2027.
  const leaving = { outside: new Set(["2027-01"]) };
  const staying = { outside: new Set<string>() };
  const hire = { outside: new Set(["2026-12"]), plannedHire: true as const };
  const rows = [leaving, staying, hire];

  it("counts only the people employed in the month and the planned hires expected by then", () => {
    expect([
      monthGridCount("2026-12", rows, undefined, peopleCounting),
      monthGridCount("2027-01", rows, undefined, peopleCounting),
    ]).toEqual(["Dec 2026: 2 people", "Jan 2027: 1 person, 1 planned hire"]);
  });

  it("keeps a row the filter shows out of a month it isn't employed in", () => {
    expect([
      monthGridCount("2026-12", rows, [leaving], peopleCounting),
      monthGridCount("2027-01", rows, [leaving], peopleCounting),
    ]).toEqual(["Dec 2026: 1 of 2 people", "Jan 2027: 0 of 1 person"]);
  });
});

describe("a panel opening beside the grid", () => {
  const saved = {
    views: [],
    unusable: [],
    applied: undefined,
    onApply: noop,
    onSave: noop,
    onRename: noop,
    onUpdate: noop,
    onDelete: noop,
    onDeleteUnusable: noop,
    onScope: noop,
    keptOn: () => undefined,
    keepsTime: false,
    timeChanged: () => false,
  };
  const range = { from: "2026-03", to: "2028-02" };
  const records = teamMonthRecords(fictionalTeamMonths);
  // A teams table, counting each row it draws, by the record drawn.
  const drawn = vi.fn();
  const base = teamsTable(fictionalTeamMonths, gridNow, [
    { id: "p-blair", name: "Blair Fictional" },
  ]);
  const table: typeof base = {
    ...base,
    columnsFor: (...given) =>
      base.columnsFor(...given).map((column) => {
        const { content } = column;
        return content === undefined
          ? column
          : {
              ...column,
              content: (record) => {
                drawn(record.id);
                return content(record);
              },
            };
      }),
  };
  const gridWith = (
    panels: readonly SidePanel[],
    onView: (view: View) => void,
  ) => (
    <MantineProvider theme={testTheme}>
      <OpenedGrid
        what="the months"
        reads={[]}
        table={table}
        counting={peopleCounting}
        records={records}
        actions={readOnlyMonthActions}
        canEdit={false}
        now={gridNow}
        range={range}
        view={emptyView}
        onView={onView}
        views={{ saved, dialogs: null }}
        panels={panels}
      />
    </MantineProvider>
  );

  it("draws no row again, though the page gives a new view handler, which the grid then calls", async () => {
    // Given the grid drawn beside no panel
    const first = vi.fn();
    const { rerender } = render(gridWith([], first));
    await screen.findByRole("grid");
    expect(drawn).toHaveBeenCalled();
    drawn.mockClear();

    // When the page opens a panel beside it, with a new view handler as a change of address gives
    const latest = vi.fn();
    rerender(
      gridWith(
        [
          {
            key: "details",
            id: "details",
            name: "details",
            node: <p>Details</p>,
          },
        ],
        latest,
      ),
    );

    // Then the panel shows and no row is drawn again
    expect(screen.getByText("Details")).toBeTruthy();
    expect(drawn).not.toHaveBeenCalled();

    // And a change of view goes to the latest handler
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /Manager/u }),
    );
    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });
});
