// SPDX-License-Identifier: Apache-2.0

// Tests for a table's timeline: each row's lanes, its line, bands, diamonds and colour, rows with no
// marks last, crowded names, a draft's Live lane, each row's menu, and the empty timeline.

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
import { DraftView } from "./status-mark.tsx";
import { testTheme, waitingDraft } from "./test-support.tsx";
import { cycle, day } from "./test-timeline-spots.ts";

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
  spots: [
    day("end", "End date", "2027-06-30"),
    day("start", "Start", "2027-01-04"),
  ],
};

function showDates(
  rows: readonly DatesRow[],
  handlers: {
    onShowDetails?: (id: string) => void;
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
        onShowDetails={handlers.onShowDetails ?? vi.fn()}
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

  it("draws a cycle as a band over its days, behind the line, with one for columns holding the same", () => {
    showDates([
      {
        ...avery,
        spots: [
          cycle("target", "Target cycle", "27.3", "2027-07-01", "2027-09-30"),
          cycle("launch", "Launch cycle", "27.3", "2027-07-01", "2027-09-30"),
          cycle("start", "Start cycle", "27.2", "2027-04-01", "2027-06-30"),
          day("neededBy", "Needed by", "2027-08-31"),
        ],
      },
    ]);
    const items = within(lane("Avery Fictional")).getAllByRole("listitem");
    expect(items.map(({ textContent }) => textContent)).toEqual([
      "Start cycle: 27.2",
      "Target cycle: 27.3. Launch cycle: 27.3",
      "Needed by, Aug 31, 2027",
    ]);
    // February to September 2027, 242 days, across the 720 pixels beside the labels at All.
    const [start, target] = items.map(({ style }) => [
      Number.parseFloat(style.left),
      Number.parseFloat(style.width),
    ]);
    expect(start?.at(0)).toBeCloseTo((59 * 720) / 242, 1);
    expect(start?.at(1)).toBeCloseTo((91 * 720) / 242, 1);
    expect(target?.at(0)).toBeCloseTo((150 * 720) / 242, 1);
    expect(target?.at(1)).toBeCloseTo((92 * 720) / 242, 1);
  });

  it("puts a cycle that overlaps another on a lane below", () => {
    showDates([
      {
        ...avery,
        spots: [
          cycle("target", "Target cycle", "27.2", "2027-04-01", "2027-06-30"),
          cycle("patch", "Patch cycle", "P9", "2027-06-15", "2027-07-14"),
        ],
      },
    ]);
    expect(
      screen
        .getAllByRole("list", { name: "Avery Fictional" })
        .map(({ textContent }) => textContent),
    ).toEqual([
      expect.stringContaining("Target cycle: 27.2"),
      expect.stringContaining("Patch cycle: P9"),
    ]);
  });

  it("puts rows with no dates last, each on an empty lane", () => {
    showDates([
      { id: "p2", name: "Blake Undated", colour: "teal", spots: [] },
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

  it("lifts a name that would touch the one before", () => {
    showDates([
      {
        ...avery,
        spots: [
          day("a", "Signed", "2027-03-01"),
          day("b", "Started", "2027-03-03"),
        ],
      },
    ]);
    const top = (name: string) =>
      within(lane("Avery Fictional")).getByText(name).style.top;
    expect(top("Started")).toContain("calc(0 ");
    expect(top("Signed")).toContain("calc(1 ");
  });

  it("stacks two names on one day, and leaves a third to the diamond's tip", () => {
    showDates([
      {
        ...avery,
        spots: [
          day("a", "Signed", "2027-03-01"),
          day("b", "Started", "2027-03-01"),
          day("c", "Staffed", "2027-03-01"),
        ],
      },
    ]);
    const row = lane("Avery Fictional");
    expect(within(row).getByText("Signed")).toBeDefined();
    expect(within(row).getByText("Started")).toBeDefined();
    expect(within(row).queryByText("Staffed")).toBeNull();
    expect(within(row).getByText(/Staffed, Mar 1, 2027$/u).textContent).toBe(
      "Signed, Mar 1, 2027. Started, Mar 1, 2027. Staffed, Mar 1, 2027",
    );
  });

  it("draws a Live lane where a draft moves its dates, with the draft's mark on its name", () => {
    showDates([
      {
        ...avery,
        draft: waitingDraft,
        live: [day("start", "Start", "2026-12-01")],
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

  it("starts a Live lane's dot inside a band that comes first", () => {
    showDates([
      {
        ...avery,
        live: [
          cycle("start", "Start cycle", "27.1", "2027-01-01", "2027-03-31"),
        ],
      },
    ]);
    const dot = within(lane("Avery Fictional as it is live"))
      .getByText(/live$/u)
      .closest("li") as HTMLElement;
    expect(dot.style.left).toBe("18px");
  });

  it("leaves the Live lane out with drafts applied, and its days out of the months shown", () => {
    render(
      <MantineProvider theme={testTheme}>
        <DraftView show="drafts">
          <DatesTimeline
            title="People timeline"
            zoomKey={zoomKey}
            today="2027-02-01"
            rows={[{ ...avery, live: [day("start", "Start", "2020-12-01")] }]}
            empty={null}
            onShowDetails={vi.fn()}
            onRemove={vi.fn()}
          />
        </DraftView>
      </MantineProvider>,
    );
    expect(
      screen.queryByRole("list", { name: "Avery Fictional as it is live" }),
    ).toBeNull();
    expect(screen.queryByText(/2020/u)).toBeNull();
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
    showDates([{ ...avery, spots: [day("start", "Start", "2027-01-04")] }]);
    const row = lane("Avery Fictional");
    expect(within(row).getAllByRole("listitem", { hidden: true })).toHaveLength(
      2,
    );
    expect(within(row).getByText("Start")).toBeDefined();
  });

  it("frames rows that have no dates by today's month, so their empty lanes show", () => {
    const timeline = showDates([
      { id: "p2", name: "Blake Undated", colour: "teal", spots: [] },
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
    // Tab moves focus to it.
    fireEvent.keyDown(document.body, { key: "Tab" });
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
    spots: [day("start", "Start", "2027-03-01")],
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

  it("opens from a right-click anywhere on its row, away from its name", async () => {
    showDates([avery, { ...avery, id: "p2", name: "Blake Example" }]);
    const row = screen
      .getByRole("button", { name: "Blake Example" })
      .closest("li") as HTMLElement;

    fireEvent.contextMenu(row);

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Blake Example")).toBeDefined();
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
