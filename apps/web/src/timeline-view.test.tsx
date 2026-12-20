// SPDX-License-Identifier: Apache-2.0

// Tests for the shared timeline: its strip of quarters following the view and scrolling it, and the
// rows a view gives it beside the release layer, with Ended on a stream past its last day.

import { MantineProvider } from "@mantine/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import { recordDraft, testTheme } from "./test-support.tsx";
import { EmptyLine } from "./empty-table.tsx";
import { atMonth, room, showTimeline, zoomKey } from "./test-timeline-view.tsx";
import { TimelineView } from "./timeline-view.tsx";

atMonth();

const view = (timeline: HTMLElement) =>
  within(timeline).getByRole("group", { name: "Fictional Timeline" });

describe("the strip", () => {
  // The timeline covers 2027: Q1 is days 0 to 90, Q2 90 to 181, Q3 181 to 273, Q4 273 to 365.
  // It opens with today, day 165, a sixth of the way across: scrolled 405 pixels, showing days
  // 135 to 315.
  const opened = 165 * 3 - room / 6;
  const furthest = 365 * 3 - room;
  // Where the view is scrolled to with a day a sixth of the way across.
  const sixthAcross = (day: number) => day * 3 - room / 6;

  const quarters = (timeline: HTMLElement) =>
    within(within(timeline).getByRole("toolbar", { name: "Quarters" }))
      .getAllByRole("button")
      .map((quarter) => ({
        name: quarter.getAttribute("aria-label")?.split(", ")[0],
        inView: quarter.hasAttribute("data-in-view"),
        current: quarter.getAttribute("aria-current") === "date",
        selected: quarter.hasAttribute("data-selected"),
      }));

  const inView = (timeline: HTMLElement) =>
    quarters(timeline)
      .filter((quarter) => quarter.inView)
      .map(({ name }) => name);

  const selected = (timeline: HTMLElement) =>
    quarters(timeline)
      .filter((quarter) => quarter.selected)
      .map(({ name }) => name);

  const button = (timeline: HTMLElement, name: string) =>
    within(timeline).getByRole("button", { name });

  // A quarter's button, whether or not it is in view or selected.
  const quarter = (timeline: HTMLElement, name: string) =>
    within(timeline).getByRole("button", {
      name: (shown) => shown.split(", ")[0] === name,
    });

  it("shows every quarter, tinting those in view and marking the current one", () => {
    const timeline = showTimeline();
    expect(view(timeline).scrollLeft).toBe(opened);
    expect(quarters(timeline)).toEqual([
      { name: "Q1 2027", inView: false, current: false, selected: false },
      { name: "Q2 2027", inView: true, current: true, selected: false },
      { name: "Q3 2027", inView: true, current: false, selected: false },
      { name: "Q4 2027", inView: true, current: false, selected: false },
    ]);
  });

  it("names the quarters in view as in view, and the one chosen as selected", async () => {
    const timeline = showTimeline();
    expect(quarter(timeline, "Q1 2027").getAttribute("aria-label")).toBe(
      "Q1 2027",
    );
    expect(quarter(timeline, "Q2 2027").getAttribute("aria-label")).toBe(
      "Q2 2027, in view",
    );
    await userEvent.click(quarter(timeline, "Q3 2027"));
    expect(quarter(timeline, "Q3 2027").getAttribute("aria-label")).toBe(
      "Q3 2027, in view, selected",
    );
  });

  // The quarters reached by Tab, in order.
  const tabStops = (timeline: HTMLElement) =>
    ["Q1 2027", "Q2 2027", "Q3 2027", "Q4 2027"].filter(
      (name) => quarter(timeline, name).tabIndex === 0,
    );

  it("is one stop for Tab, at the first quarter in view", async () => {
    const timeline = showTimeline();
    act(() => {
      button(timeline, "Previous quarter").focus();
    });
    await userEvent.tab();
    expect(document.activeElement).toBe(quarter(timeline, "Q2 2027"));
    await userEvent.tab();
    expect(document.activeElement).toBe(button(timeline, "Next quarter"));
  });

  it("keeps Tab on the quarter focused while focus is in the strip, and goes back to the first in view once it leaves", () => {
    const timeline = showTimeline();
    act(() => {
      quarter(timeline, "Q4 2027").focus();
    });
    expect(tabStops(timeline)).toEqual(["Q4 2027"]);
    act(() => {
      button(timeline, "Today").focus();
    });
    expect(tabStops(timeline)).toEqual(["Q2 2027"]);
    act(() => {
      quarter(timeline, "Q4 2027").focus();
    });
    act(() => {
      (document.activeElement as HTMLElement).blur();
    });
    expect(tabStops(timeline)).toEqual(["Q2 2027"]);
  });

  it("moves between quarters with the arrow keys, Home and End", async () => {
    const timeline = showTimeline();
    act(() => {
      quarter(timeline, "Q1 2027").focus();
    });
    const focusedAfter = async (keys: string) => {
      await userEvent.keyboard(keys);
      return document.activeElement?.getAttribute("aria-label");
    };
    expect(await focusedAfter("{ArrowRight}")).toBe("Q2 2027, in view");
    expect(await focusedAfter("{End}")).toBe("Q4 2027, in view");
    expect(await focusedAfter("{ArrowRight}")).toBe("Q4 2027, in view");
    expect(await focusedAfter("{Home}")).toBe("Q1 2027");
    expect(await focusedAfter("{ArrowLeft}")).toBe("Q1 2027");
    expect(await focusedAfter("a")).toBe("Q1 2027");
    // Alt with an arrow key is the browser's, such as Back.
    expect(await focusedAfter("{Alt>}{ArrowRight}{/Alt}")).toBe("Q1 2027");
  });

  it("scrolls a quarter chosen a sixth of the way across, the end of the one before in sight", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q3 2027"));
    expect(view(timeline).scrollLeft).toBe(sixthAcross(181));
    expect(inView(timeline)).toEqual(["Q2 2027", "Q3 2027", "Q4 2027"]);
    expect(selected(timeline)).toEqual(["Q3 2027"]);
  });

  it("chooses the quarter focused with Enter or Space, the arrow keys only moving focus", async () => {
    const timeline = showTimeline();
    act(() => {
      quarter(timeline, "Q1 2027").focus();
    });
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(view(timeline).scrollLeft).toBe(opened);
    expect(selected(timeline)).toEqual([]);
    await userEvent.keyboard("{Enter}");
    expect(view(timeline).scrollLeft).toBe(sixthAcross(181));
    expect(selected(timeline)).toEqual(["Q3 2027"]);
    await userEvent.keyboard("{ArrowLeft}[Space]");
    expect(view(timeline).scrollLeft).toBe(sixthAcross(90));
    expect(selected(timeline)).toEqual(["Q2 2027"]);
  });

  it("selects a quarter chosen with the view already at the timeline's end, though the view cannot move", async () => {
    const timeline = showTimeline();
    view(timeline).scrollLeft = furthest;
    fireEvent.scroll(view(timeline));
    act(() => {
      quarter(timeline, "Q4 2027").focus();
    });
    await userEvent.keyboard("{Enter}");
    expect(view(timeline).scrollLeft).toBe(furthest);
    expect(selected(timeline)).toEqual(["Q4 2027"]);
  });

  it("selects no quarter once Today is chosen", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q3 2027"));
    await userEvent.click(button(timeline, "Today"));
    expect(selected(timeline)).toEqual([]);
  });

  it("selects no quarter once the zoom changes, though the view stays at the timeline's start", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q1 2027"));
    expect(view(timeline).scrollLeft).toBe(0);
    expect(selected(timeline)).toEqual(["Q1 2027"]);
    // All fits the whole year across, so the view stays at its start.
    await userEvent.click(within(timeline).getByRole("radio", { name: "All" }));
    expect(view(timeline).scrollLeft).toBe(0);
    expect(selected(timeline)).toEqual([]);
  });

  it("selects the quarter an arrow steps to, and none once the view moves elsewhere", async () => {
    const timeline = showTimeline();
    await userEvent.click(button(timeline, "Previous quarter"));
    expect(selected(timeline)).toEqual(["Q2 2027"]);
    view(timeline).scrollLeft = 0;
    fireEvent.scroll(view(timeline));
    expect(selected(timeline)).toEqual([]);
  });

  it("steps a quarter at a time, as far as the timeline goes", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q3 2027"));
    await userEvent.click(button(timeline, "Next quarter"));
    // Q4 a sixth of the way across is past the furthest the view scrolls.
    expect(view(timeline).scrollLeft).toBe(furthest);
    expect(button(timeline, "Next quarter").getAttribute("aria-disabled")).toBe(
      "true",
    );
    await userEvent.click(button(timeline, "Previous quarter"));
    expect(view(timeline).scrollLeft).toBe(sixthAcross(181));
  });

  it("goes back to the start of the quarter a sixth of the way across", async () => {
    const timeline = showTimeline();
    await userEvent.click(button(timeline, "Previous quarter"));
    expect(view(timeline).scrollLeft).toBe(sixthAcross(90));
  });

  it("goes on to the timeline's end when no quarter starts after a sixth of the way across", async () => {
    // Days shows two weeks, 38.57 pixels a day; mid-November is past Q4's start a sixth across.
    localStorage.setItem(zoomKey, '"days"');
    const timeline = showTimeline({ today: "2027-11-15" });
    await userEvent.click(button(timeline, "Next quarter"));
    expect(view(timeline).scrollLeft).toBeCloseTo((365 * room) / 14 - room);
    expect(selected(timeline)).toEqual([]);
  });

  it("follows the reader's scrolling", () => {
    const timeline = showTimeline();
    view(timeline).scrollLeft = 0;
    fireEvent.scroll(view(timeline));
    expect(inView(timeline)).toEqual(["Q1 2027", "Q2 2027"]);
    expect(
      button(timeline, "Previous quarter").getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("goes back to today", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q4 2027"));
    await userEvent.click(button(timeline, "Today"));
    expect(view(timeline).scrollLeft).toBe(opened);
    expect(inView(timeline)).toEqual(["Q2 2027", "Q3 2027", "Q4 2027"]);
  });

  describe("with every cycle before today", () => {
    // The timeline runs to the end of February 2028, day 425; today, day 410, is too near its end to
    // sit a sixth of the way across.
    const atEnd = 425 * 3 - room;

    it("takes in today, with its line, Today and its quarter marked", () => {
      const timeline = showTimeline({ today: "2028-02-15" });
      expect(
        within(timeline).getByText(
          (_, element) => element?.textContent === "Today, Feb 15, 2028",
          { selector: "span" },
        ),
      ).toBeDefined();
      expect(
        quarters(timeline)
          .filter(({ current }) => current)
          .map(({ name }) => name),
      ).toEqual(["Q1 2028"]);
    });

    it("opens at the timeline's end, and Today goes back there", async () => {
      const timeline = showTimeline({ today: "2028-02-15" });
      expect(view(timeline).scrollLeft).toBe(atEnd);
      await userEvent.click(quarter(timeline, "Q1 2027"));
      await userEvent.click(button(timeline, "Today"));
      expect(view(timeline).scrollLeft).toBe(atEnd);
    });
  });

  it("holds the day in the middle of the view while zooming after a quarter is chosen", async () => {
    const timeline = showTimeline();
    await userEvent.click(quarter(timeline, "Q3 2027"));
    // The middle was day 181 - 30 + 90 = 241; Week shows 42 days across 540 pixels.
    await userEvent.click(
      within(timeline).getByRole("radio", { name: "Week" }),
    );
    expect(view(timeline).scrollLeft).toBeCloseTo((241 * room) / 42 - room / 2);
    // Six weeks around day 241, late August, are in Q3.
    expect(inView(timeline)).toEqual(["Q3 2027"]);
  });
});

describe("a view's own rows", () => {
  const ownRows = (last: string) => ({
    name: "Fictional rows",
    range: { first: "2027-03-10", last },
    rows: [
      {
        id: "r1",
        name: "Fictional Row",
        label: "Fictional Row",
        lanes: (px: (days: number) => string) => <span>{px(10)} wide</span>,
      },
    ],
  });

  it("names a stream Ended once its last day has passed", () => {
    const labels = (today: string) => {
      const timeline = showTimeline({
        streams: [fictionalStream({ endsOn: "2027-05-15" })],
        today,
      });
      const shown = within(timeline).queryByText("Ended") !== null;
      cleanup();
      return shown;
    };
    expect([labels("2027-05-15"), labels("2027-05-16")]).toEqual([false, true]);
  });

  it("names a release that fits after its draft's dot and its colour's square, and marks none that doesn't", () => {
    // Given two drafted releases on one quarter each: a short name that fits, and a long one
    const drafted = recordDraft({ action: "changed", changed: ["name"] });
    const timeline = showTimeline({
      streams: [
        fictionalStream({
          releases: [
            fictionalRelease({ name: "Fit", colour: "grape", draft: drafted }),
            fictionalRelease({
              id: "30000000-0000-4000-8000-000000000002",
              name: "A release name far too long for one quarter's strip",
              firstCycle: "2027-04-01",
              lastCycle: "2027-04-01",
              colour: "teal",
              draft: drafted,
            }),
          ],
        }),
      ],
    });

    // Then only the release that fits shows its square, and only its name is drawn on its strip
    expect([
      [...timeline.querySelectorAll<HTMLElement>("[data-colour]")].map(
        (square) => square.dataset.colour,
      ),
      within(timeline).queryAllByText("Fit", {
        ignore: ".mantine-VisuallyHidden-root",
      }).length,
    ]).toEqual([["grape"], 1]);
  });

  it("leaves room for a release's square when deciding whether its name fits", () => {
    // Given a release on a quarter of 90 days, 270 pixels, whose name and square fit, and one on a
    // quarter of 91 days, 273 pixels, whose name fits only without its square
    const timeline = showTimeline({
      streams: [
        fictionalStream({
          releases: [
            fictionalRelease({ name: "N".repeat(35), colour: "grape" }),
            fictionalRelease({
              id: "30000000-0000-4000-8000-000000000002",
              name: "W".repeat(37),
              firstCycle: "2027-04-01",
              lastCycle: "2027-04-01",
              colour: "teal",
            }),
          ],
        }),
      ],
    });

    // Then only the first is named on its strip
    expect(
      [...timeline.querySelectorAll<HTMLElement>("[data-colour]")].map(
        (square) => square.dataset.colour,
      ),
    ).toEqual(["grape"]);
  });

  it("draws the view's rows at the timeline's scale, under the release layer", () => {
    const timeline = showTimeline({ rows: ownRows("2027-05-20") });
    expect(
      within(timeline)
        .getAllByRole("list", { name: /^(Schedules|Fictional rows)$/ })
        .map((list) => list.getAttribute("aria-label")),
    ).toEqual(["Schedules", "Fictional rows"]);
    const row = within(
      within(timeline).getByRole("list", { name: "Fictional rows" }),
    ).getByRole("listitem");
    expect(row.textContent).toBe("Fictional Row30px wide");
  });

  it("covers the days the view's rows need beyond the release layer's", () => {
    const timeline = showTimeline({ rows: ownRows("2028-02-20") });
    expect(
      within(within(timeline).getByRole("toolbar", { name: "Quarters" }))
        .getAllByRole("button")
        .at(-1)
        ?.getAttribute("aria-label"),
    ).toBe("Q1 2028");
  });

  it("shows the view's rows alone without a release layer", () => {
    const timeline = showTimeline({ streams: [], rows: ownRows("2027-05-20") });
    expect(
      within(timeline).queryByRole("list", { name: "Schedules" }),
    ).toBeNull();
    expect(
      within(timeline).getByRole("list", { name: "Fictional rows" }),
    ).toBeDefined();
  });
});

describe("today", () => {
  it("is marked by its line alone, named only to screen readers", () => {
    const timeline = showTimeline();
    const named = within(timeline).getByText(
      (_, element) => element?.textContent === "Today, Jun 15, 2027",
      { selector: "span" },
    );
    expect(named.className).toContain("mantine-VisuallyHidden-root");
  });
});

describe("a view's own start", () => {
  it.each([
    ["none is kept", undefined],
    ["the zoom kept isn't one it offers", '"fortnight"'],
  ])("opens at the zoom the view sets when %s", (_case, stored) => {
    if (stored === undefined) localStorage.removeItem(zoomKey);
    else localStorage.setItem(zoomKey, stored);
    render(
      <MantineProvider theme={testTheme}>
        <TimelineView
          title="Fictional Timeline"
          zoomKey={zoomKey}
          layerForm="releases"
          defaultZoom="all"
          rows={{
            name: "Fictional rows",
            range: { first: "2027-01-04", last: "2027-03-01" },
            rows: [],
          }}
          today="2027-02-01"
        />
      </MantineProvider>,
    );
    expect(
      screen.getByRole<HTMLInputElement>("radio", { name: "All" }).checked,
    ).toBe(true);
  });

  it("draws rows with no dates on empty lanes, framed as it is told, rather than its empty state", () => {
    render(
      <MantineProvider theme={testTheme}>
        <TimelineView
          title="Fictional Timeline"
          zoomKey={zoomKey}
          layerForm="releases"
          today="2027-02-01"
          rows={{
            name: "Fictional rows",
            rows: [
              {
                id: "undated",
                name: "Fictional Undated",
                label: "Fictional Undated",
                lanes: () => null,
              },
            ],
          }}
          spanWhileEmpty={{ first: "2027-01-01", last: "2027-12-31" }}
          empty={<EmptyLine words="No people on the timeline yet" />}
        />
      </MantineProvider>,
    );
    expect(screen.getByText("Fictional Undated")).toBeDefined();
    expect(screen.queryByText("No people on the timeline yet")).toBeNull();
  });

  it("draws nothing, not its empty state, while its rows have no dates and nothing frames them", () => {
    render(
      <MantineProvider theme={testTheme}>
        <TimelineView
          title="Fictional Timeline"
          zoomKey={zoomKey}
          layerForm="releases"
          today="2027-02-01"
          rows={{
            name: "Fictional rows",
            rows: [
              {
                id: "undated",
                name: "Fictional Undated",
                label: "Fictional Undated",
                lanes: () => null,
              },
            ],
          }}
          empty={<EmptyLine words="No people on the timeline yet" />}
        />
      </MantineProvider>,
    );
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("shows the empty state it gives while it draws nothing, under its title", () => {
    render(
      <MantineProvider theme={testTheme}>
        <TimelineView
          title="Fictional Timeline"
          zoomKey={zoomKey}
          layerForm="releases"
          today="2027-02-01"
          empty={
            <EmptyLine
              words="No people on the timeline yet"
              below={<a href="#add">Add all 9 people</a>}
            />
          }
        />
      </MantineProvider>,
    );
    const timeline = screen.getByRole("region", { name: "Fictional Timeline" });
    expect(
      within(timeline).getByText("No people on the timeline yet"),
    ).toBeDefined();
    expect(
      within(timeline).getByRole("link", { name: "Add all 9 people" }),
    ).toBeDefined();
    expect(within(timeline).queryByRole("radio")).toBeNull();
  });
});
