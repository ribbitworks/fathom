// SPDX-License-Identifier: Apache-2.0

// Tests for a table's timeline of dates: each row's lane, its span, named diamonds and colour, rows
// with no dates last, crowded names, a draft's Live lane, each row's menu, and the empty timeline.

import { MantineProvider } from "@mantine/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DatesRow, DatesTimeline } from "./dates-timeline.tsx";
import { EmptyLine } from "./empty-table.tsx";
import { focusRecordCell } from "./grid-row.tsx";
import { testTheme, waitingDraft } from "./test-support.tsx";

const zoomKey = "fathom-test-dates-timeline-zoom";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => 900,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(zoomKey);
});

const avery: DatesRow = {
  id: "p1",
  name: "Avery Fictional",
  colour: "violet",
  dates: [
    { key: "end", name: "End date", day: "2027-06-30" },
    { key: "start", name: "Start", day: "2027-01-04" },
  ],
};

function showDates(
  rows: readonly DatesRow[],
  handlers: {
    onShowDetails?: ((id: string) => void) | null;
    onRemove?: (id: string) => void;
  } = {},
) {
  render(
    <MantineProvider theme={testTheme}>
      <DatesTimeline
        title="People timeline"
        zoomKey={zoomKey}
        today="2027-02-01"
        rows={rows}
        empty={<EmptyLine words="No people on the timeline yet" />}
        onShowDetails={
          handlers.onShowDetails === null
            ? undefined
            : (handlers.onShowDetails ?? vi.fn())
        }
        onRemove={handlers.onRemove ?? vi.fn()}
      />
    </MantineProvider>,
  );
  return screen.queryByRole("region", { name: "People timeline" });
}

const lane = (name: string) => screen.getByRole("list", { name });

describe("a row's lane", () => {
  it("spans its dates, with a diamond for each named by its column, in its colour", () => {
    showDates([avery]);
    const row = lane("Avery Fictional");
    expect(within(row).getByText("Start")).toBeDefined();
    expect(within(row).getByText("End date")).toBeDefined();
    expect(
      within(row)
        .getAllByText(/^(Start|End date), /u)
        .map(({ textContent }) => textContent),
    ).toEqual(["Start, Jan 4, 2027", "End date, Jun 30, 2027"]);
    const coloured = row.closest<HTMLElement>('[style*="--release-filled"]');
    expect(coloured?.style.getPropertyValue("--release-filled")).toContain(
      "violet",
    );
  });

  it("names a month's diamond by its month, though it sits on the month's last day", () => {
    showDates([
      {
        id: "f1",
        name: "Offline Fictional",
        colour: "teal",
        dates: [
          {
            key: "neededBy",
            name: "Needed by",
            day: "2027-02-28",
            month: "2027-02",
          },
        ],
      },
    ]);
    expect(
      within(lane("Offline Fictional")).getByText(/^Needed by, /u).textContent,
    ).toBe("Needed by, Feb 2027");
  });

  it("puts rows with no dates last, each on an empty lane", () => {
    showDates([
      { id: "p2", name: "Blake Undated", colour: "teal", dates: [] },
      avery,
    ]);
    expect(
      screen
        .getAllByRole("list", { name: /^(Avery|Blake)/u })
        .map((list) => list.getAttribute("aria-label")),
    ).toEqual(["Avery Fictional", "Blake Undated"]);
    expect(within(lane("Blake Undated")).queryAllByRole("listitem")).toEqual(
      [],
    );
  });

  it("lifts a name that would touch the one before, and leaves one out with both lines full, its diamond's tip naming it", () => {
    showDates([
      {
        ...avery,
        dates: [
          { key: "a", name: "Signed", day: "2027-03-01" },
          { key: "b", name: "Started", day: "2027-03-01" },
          { key: "c", name: "Staffed", day: "2027-03-01" },
        ],
      },
    ]);
    const row = lane("Avery Fictional");
    expect(within(row).getByText("Signed")).toBeDefined();
    expect(within(row).getByText("Started")).toBeDefined();
    expect(within(row).queryByText("Staffed")).toBeNull();
    expect(within(row).getByText(/^Staffed, /u)).toBeDefined();
  });

  it("draws a Live lane where a draft moves its dates, with the draft's mark on its name", () => {
    showDates([
      {
        ...avery,
        draft: waitingDraft,
        live: [{ key: "start", name: "Start", day: "2026-12-01" }],
      },
    ]);
    const live = lane("Avery Fictional as it is live");
    expect(within(live).getByText(/^Start, Dec 1, 2026/u)).toBeDefined();
    expect(within(live).getByText(/live$/u)).toBeDefined();
    const label = screen.getByRole("button", { name: /^Avery Fictional/u });
    expect(label.closest("li")?.textContent).toMatch(
      /^Avery Fictional, Draft/u,
    );
  });

  it("draws each diamond in the middle of its day, across a timeline framed in whole months", () => {
    showDates([avery]);
    // January to June 2027, 181 days, across the 720 pixels beside the labels at All.
    const start = within(lane("Avery Fictional"))
      .getByText(/^Start, /u)
      .closest("li") as HTMLElement;
    expect(Number.parseFloat(start.style.left)).toBeCloseTo(
      (3.5 * 720) / 181,
      1,
    );
  });

  it("draws one date as a diamond alone, with no span", () => {
    showDates([
      { ...avery, dates: [{ key: "start", name: "Start", day: "2027-01-04" }] },
    ]);
    const row = lane("Avery Fictional");
    expect(within(row).getAllByRole("listitem", { hidden: true })).toHaveLength(
      2,
    );
    expect(within(row).getByText("Start")).toBeDefined();
  });

  it("frames rows that have no dates by today's month, so their empty lanes show", () => {
    const timeline = showDates([
      { id: "p2", name: "Blake Undated", colour: "teal", dates: [] },
    ]);
    expect(timeline).not.toBeNull();
    expect(lane("Blake Undated")).toBeDefined();
  });
});

describe("a diamond's tip", () => {
  it("shows when the diamond has focus, so it can be read from the keyboard", async () => {
    showDates([avery]);
    const start = within(lane("Avery Fictional"))
      .getByText(/^Start, /u)
      .closest("li") as HTMLElement;
    expect(start.tabIndex).toBe(0);
    start.focus();
    expect(await screen.findByRole("tooltip")).toHaveProperty(
      "textContent",
      "Start, Jan 4, 2027",
    );
  });
});

describe("the diamonds from the keyboard", () => {
  const blake: DatesRow = {
    id: "p2",
    name: "Blake Fictional",
    colour: "teal",
    dates: [{ key: "start", name: "Start", day: "2027-03-01" }],
  };
  const diamond = (row: string, words: RegExp) =>
    within(lane(row)).getByText(words).closest("li") as HTMLElement;

  it("are one Tab stop, the first, with the arrow keys, Home and End moving among them", async () => {
    showDates([avery, blake]);
    const start = diamond("Avery Fictional", /^Start, /u);
    const end = diamond("Avery Fictional", /^End date, /u);
    const blakeStart = diamond("Blake Fictional", /^Start, /u);
    expect([start, end, blakeStart].map(({ tabIndex }) => tabIndex)).toEqual([
      0, -1, -1,
    ]);

    start.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(end);
    // Tab comes back to the diamond last focused.
    expect([start.tabIndex, end.tabIndex]).toEqual([-1, 0]);

    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(blakeStart);
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(start);
    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(end);
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(start);

    // A key with nowhere to go leaves focus where it is, and one held with Alt is the browser's.
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(start);
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(document.activeElement).toBe(start);
  });

  it("give Tab back to the first diamond once the one last focused leaves, and keep it while it stays", () => {
    const timeline = (rows: readonly DatesRow[]) => (
      <MantineProvider theme={testTheme}>
        <DatesTimeline
          title="People timeline"
          zoomKey={zoomKey}
          today="2027-02-01"
          rows={rows}
          empty={<EmptyLine words="No people on the timeline yet" />}
          onShowDetails={vi.fn()}
          onRemove={vi.fn()}
        />
      </MantineProvider>
    );
    const { rerender } = render(timeline([avery, blake]));
    diamond("Blake Fictional", /^Start, /u).focus();

    // While Blake stays, Tab still comes back to Blake's diamond.
    rerender(timeline([blake, avery]));
    expect(diamond("Blake Fictional", /^Start, /u).tabIndex).toBe(0);

    rerender(timeline([avery]));
    expect(diamond("Avery Fictional", /^Start, /u).tabIndex).toBe(0);
  });

  it("leave keys pressed elsewhere on the timeline alone", async () => {
    showDates([avery]);
    const name = screen.getByRole("button", { name: "Avery Fictional" });
    name.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(name);
  });
});

describe("a row's menu", () => {
  it("offers Show details, Copy link once saved, and Remove from timeline, from its ⋯", async () => {
    const onRemove = vi.fn();
    showDates([{ ...avery, link: { kind: "person", keyNumber: 7 } }], {
      onRemove,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Avery Fictional" }),
    );
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Show details", "Copy link", "Remove from timeline"]);
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Remove from timeline" }),
    );
    expect(onRemove).toHaveBeenCalledWith("p1");
  });

  it("opens from a right-click on its name, which shows its details when clicked", async () => {
    const onShowDetails = vi.fn();
    showDates([avery], { onShowDetails });
    const name = screen.getByRole("button", { name: "Avery Fictional" });
    fireEvent.contextMenu(name);
    expect(await screen.findByRole("menu")).toBeDefined();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(name);
    expect(onShowDetails).toHaveBeenCalledWith("p1");
  });
});

describe("a row of a kind with no details", () => {
  const offersNoShowDetails = async () => {
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).queryByRole("menuitem", { name: "Show details" }),
    ).toBeNull();
    expect(
      within(menu).getByRole("menuitem", { name: "Remove from timeline" }),
    ).toBeDefined();
  };
  const name = () => screen.getByRole("button", { name: "Avery Fictional" });

  it("offers no Show details, its name opening its menu instead", async () => {
    showDates([avery], { onShowDetails: null });
    await userEvent.click(name());
    await offersNoShowDetails();
  });

  it("opens its menu with Enter on its name, marked as opening one", async () => {
    showDates([avery], { onShowDetails: null });
    expect(name().getAttribute("aria-haspopup")).toBe("menu");
    name().focus();
    await userEvent.keyboard("{Enter}");
    await offersNoShowDetails();
  });

  it("opens its menu with Shift+F10 on its name", async () => {
    showDates([avery], { onShowDetails: null });
    name().focus();
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    await offersNoShowDetails();
  });

  it("opens its menu from a right-click on its name", async () => {
    showDates([avery], { onShowDetails: null });
    fireEvent.contextMenu(name());
    await offersNoShowDetails();
  });
});

describe("a row's menu from the keyboard", () => {
  it("opens with Shift+F10 on its name, and Show details shows them", async () => {
    const onShowDetails = vi.fn();
    showDates([avery], { onShowDetails });
    screen.getByRole("button", { name: "Avery Fictional" }).focus();
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    await userEvent.click(
      within(await screen.findByRole("menu")).getByRole("menuitem", {
        name: "Show details",
      }),
    );
    expect(onShowDetails).toHaveBeenCalledWith("p1");
  });
});

describe("closing a row's details", () => {
  it("puts focus back on its name", async () => {
    showDates([avery]);

    focusRecordCell("p1", "preferredName");

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Avery Fictional" }),
      );
    });
  });
});

describe("an empty timeline", () => {
  it("shows its empty state while no rows are on it", () => {
    const timeline = showDates([]);
    expect(
      within(timeline as HTMLElement).getByText(
        "No people on the timeline yet",
      ),
    ).toBeDefined();
  });
});
