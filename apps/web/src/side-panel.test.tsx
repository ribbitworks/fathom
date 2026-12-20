// SPDX-License-Identifier: Apache-2.0

// Tests for side panels: the slide, for people whose computer allows motion, where the panels'
// column widens as they open and narrows as they close, and a closed panel stays, out of reach,
// until its slide ends, or until a panel opens again (the other tests run with less motion, where a
// panel goes as soon as it closes); and panels stacked, sharing one width and the height between
// them; and a panel's frame, with its heading and Esc.

import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stackShares } from "./height-share-edge.tsx";
import {
  motionLasts,
  panelWidths,
  SidePanelFrame,
  sidePanelScroll,
  roomWithoutScrollBar,
} from "./side-panel.tsx";
import { drawn, keptHeights } from "./side-panel-stack.tsx";
import { testTheme } from "./test-support.tsx";
import {
  withWindowWidth,
  narrowTo,
  layout,
  one,
  slideEnds,
  layoutOf,
  sliding,
  place,
} from "./test-side-panels.tsx";

withWindowWidth();

describe("a side panel", () => {
  it("stays out of reach while it slides out, and goes once its slide ends", () => {
    const { rerender } = render(layout([]));
    rerender(layout([one("Panel")]));
    expect(sliding(place())).toBe(true);
    expect(
      layoutOf(place()).style.getPropertyValue("--side-panel-column"),
    ).toBe("0px");
    slideEnds(place());
    expect(sliding(place())).toBe(false);
    expect(
      layoutOf(place()).style.getPropertyValue("--side-panel-column"),
    ).not.toBe("0px");
    expect(place().hasAttribute("inert")).toBe(false);
    rerender(layout([]));
    expect(place().hasAttribute("inert")).toBe(true);
    expect(sliding(place())).toBe(true);
    slideEnds(screen.getByText("Panel"));
    expect(screen.getByText("Panel")).toBeDefined();
    slideEnds(place());
    expect(screen.queryByText("Panel")).toBeNull();
  });

  it("opens again at once while it slides out", () => {
    const { rerender } = render(layout([one("Panel")]));
    rerender(layout([]));
    rerender(layout([one("Panel again")]));
    expect(screen.queryByText("Panel")).toBeNull();
    const shown = screen
      .getByText("Panel again")
      .closest("[data-side-panel]") as HTMLElement;
    expect(shown.hasAttribute("inert")).toBe(false);
    slideEnds(shown);
    expect(screen.getByText("Panel again")).toBeDefined();
  });

  it("keeps its width, and what each panel holds, as another opens above or below it and closes", () => {
    const { rerender } = render(layout([one("Below", "below")]));
    const below = screen.getByText("Below");
    const width = () =>
      layoutOf(below).style.getPropertyValue("--side-panel-column");
    const before = width();
    rerender(layout([one("Above", "above"), one("Below", "below")]));
    expect([width(), sliding(below), screen.getByText("Below")]).toEqual([
      before,
      false,
      below,
    ]);
    expect(
      screen
        .getByRole("separator", { name: "Resize above and below" })
        .getAttribute("aria-controls"),
    ).toBe("above below");
    rerender(layout([one("Below", "below")]));
    expect([width(), screen.getByText("Below")]).toEqual([before, below]);
  });
});

describe("stacked panels", () => {
  const stacked = () =>
    render(layout([one("Above", "above"), one("Below", "below")]));
  const edge = () =>
    screen.getByRole("separator", {
      name: "Resize heights of above and below",
    });
  const grows = (text: string) =>
    (
      screen.getByText(text).parentElement as HTMLElement
    ).style.getPropertyValue("--stack-share");

  it("share the height by the edge between them, from the keyboard, and keep it for next time", async () => {
    localStorage.clear();
    const { unmount } = stacked();
    expect(edge().getAttribute("aria-controls")).toBe("above below");
    expect(edge().getAttribute("aria-valuenow")).toBe("50");
    act(() => {
      edge().focus();
    });
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(edge().getAttribute("aria-valuenow")).toBe(
      String(50 + 2 * stackShares.step),
    );
    await userEvent.keyboard("{ArrowUp}");
    expect(edge().getAttribute("aria-valuenow")).toBe(
      String(50 + stackShares.step),
    );
    unmount();
    stacked();
    expect(edge().getAttribute("aria-valuenow")).toBe(
      String(50 + stackShares.step),
    );
    expect(Number(grows("Above")) / Number(grows("Below"))).toBeCloseTo(
      (50 + stackShares.step) / (50 - stackShares.step),
    );
  });

  it("leave a panel alone, after the edge was moved and its neighbour closed, the whole height", async () => {
    // Given the edge moved, so the panel below keeps less than half
    localStorage.clear();
    const { rerender } = stacked();
    act(() => {
      edge().focus();
    });
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    // When the panel above closes and is gone
    rerender(layout([one("Below", "below")]));
    fireEvent.transitionEnd(
      screen.getByText("Above").parentElement as HTMLElement,
    );
    // Then the one left fills the column
    expect(Number(grows("Below"))).toBe(1);
  });

  it("start sharing the height evenly where what was kept is no weight, and keep a move from there", async () => {
    // Given heights kept by hand: one not a number, one below none
    localStorage.clear();
    localStorage.setItem(
      "fathom-test-panel-width-heights",
      JSON.stringify({ above: "tall", below: -3 }),
    );
    // When the panels open
    stacked();
    // Then they share the height evenly
    expect(edge().getAttribute("aria-valuenow")).toBe("50");
    expect(grows("Above")).toBe(grows("Below"));
    // And moving the edge keeps the move
    act(() => {
      edge().focus();
    });
    await userEvent.keyboard("{ArrowDown}");
    expect(edge().getAttribute("aria-valuenow")).toBe(
      String(50 + stackShares.step),
    );
  });

  it("give a panel kept with less than its least share its least", () => {
    localStorage.clear();
    localStorage.setItem(
      "fathom-test-panel-width-heights",
      JSON.stringify({ above: 1, below: 99 }),
    );
    stacked();
    expect(edge().getAttribute("aria-valuenow")).toBe(
      String(stackShares.least),
    );
  });

  it("share the height by dragging the edge, leaving each its least", () => {
    localStorage.clear();
    stacked();
    const box = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    vi.spyOn(
      screen.getByText("Above").parentElement as HTMLElement,
      "getBoundingClientRect",
    ).mockReturnValue(box(0, 200));
    vi.spyOn(
      screen.getByText("Below").parentElement as HTMLElement,
      "getBoundingClientRect",
    ).mockReturnValue(box(200, 400));
    const separator = edge();
    separator.setPointerCapture = vi.fn();
    let captured = false;
    separator.hasPointerCapture = () => captured;
    fireEvent.pointerMove(separator, { clientY: 100 });
    expect(separator.getAttribute("aria-valuenow")).toBe("50");
    fireEvent.pointerDown(separator, { pointerId: 1 });
    captured = true;
    fireEvent.pointerMove(separator, { clientY: 280 });
    expect(separator.getAttribute("aria-valuenow")).toBe("70");
    fireEvent.pointerMove(separator, { clientY: 10 });
    expect(separator.getAttribute("aria-valuenow")).toBe(
      String(stackShares.least),
    );
  });

  it("shrink away a panel closed, out of reach, and grow one opened into its place", () => {
    const { rerender } = render(
      layout([one("Above", "above"), one("Below", "below")]),
    );
    const item = (text: string) =>
      screen.getByText(text).parentElement as HTMLElement;
    const above = screen.getByText("Above");
    rerender(layout([one("Below", "below")]));
    expect(item("Above").hasAttribute("inert")).toBe(true);
    expect(item("Above").className).toMatch(/stackItemLeaving/u);
    fireEvent.transitionEnd(above);
    expect(screen.getByText("Above")).toBe(above);
    fireEvent.transitionEnd(item("Above"));
    expect(screen.queryByText("Above")).toBeNull();
    rerender(layout([one("Above", "above"), one("Below", "below")]));
    expect(item("Above").className).toMatch(/stackItemArriving/u);
    expect(
      screen.getAllByRole("separator")[1]?.parentElement?.className,
    ).toMatch(/stackEdgeMoving/u);
    fireEvent.transitionEnd(item("Above"));
    expect(item("Above").className).not.toMatch(/stackItemArriving/u);
  });

  it("keeps a panel closed while it shrinks away, if it opens again", () => {
    const { rerender } = render(
      layout([one("Above", "above"), one("Below", "below")]),
    );
    const above = screen.getByText("Above");
    rerender(layout([one("Below", "below")]));
    rerender(layout([one("Above", "above"), one("Below", "below")]));
    expect(screen.getByText("Above")).toBe(above);
    expect((above.parentElement as HTMLElement).hasAttribute("inert")).toBe(
      false,
    );
  });

  it("keep what they hold as the window narrows and widens, with no edge to widen them while narrow", async () => {
    render(
      layout([
        {
          key: "above",
          id: "above",
          name: "above",
          node: <input aria-label="Written" />,
        },
        one("Below", "below"),
      ]),
    );
    const written = screen.getByRole("textbox", { name: "Written" });
    await userEvent.type(written, "Kept");
    narrowTo(true);
    expect(
      screen.queryByRole("separator", { name: "Resize above and below" }),
    ).toBeNull();
    expect(screen.getByRole("textbox", { name: "Written" })).toBe(written);
    narrowTo(false);
    expect(screen.getAllByRole("separator")).toHaveLength(2);
    expect((written as HTMLInputElement).value).toBe("Kept");
  });

  it("settle a panel's motion that the browser never ends, once it has had its time", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        layout([one("Above", "above"), one("Below", "below")]),
      );
      rerender(layout([one("Below", "below")]));
      expect(screen.getByText("Above")).toBeDefined();
      act(() => {
        vi.advanceTimersByTime(motionLasts);
      });
      expect(screen.queryByText("Above")).toBeNull();
      rerender(layout([]));
      expect(screen.getByText("Below")).toBeDefined();
      act(() => {
        vi.advanceTimersByTime(motionLasts);
      });
      expect(screen.queryByText("Below")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stop sliding at once as the window narrows mid-slide", () => {
    const { rerender } = render(layout([]));
    rerender(layout([one("Panel")]));
    expect(sliding(place())).toBe(true);
    narrowTo(true);
    expect(sliding(place())).toBe(false);
  });

  it("settle at once as the window narrows mid-motion", () => {
    const { rerender } = render(
      layout([one("Above", "above"), one("Below", "below")]),
    );
    rerender(layout([one("Below", "below")]));
    expect(screen.getByText("Above")).toBeDefined();
    narrowTo(true);
    expect(screen.queryByText("Above")).toBeNull();
  });

  it("settle a panel whose growing the browser cancels", () => {
    const { rerender } = render(layout([one("Below", "below")]));
    rerender(layout([one("Above", "above"), one("Below", "below")]));
    const item = screen.getByText("Above").parentElement as HTMLElement;
    fireEvent(
      screen.getByText("Above"),
      new Event("transitioncancel", { bubbles: true }),
    );
    expect(item.className).toMatch(/stackItemArriving/u);
    fireEvent(item, new Event("transitioncancel", { bubbles: true }));
    expect(item.className).not.toMatch(/stackItemArriving/u);
  });
});

describe("the panels' kept size", () => {
  const widthEdge = () =>
    screen.getByRole("separator", { name: "Resize above" });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  // The panels' layout, measured as this many pixels wide.
  const layoutWide = (width: number) =>
    vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue(DOMRect.fromRect({ width }));

  it.each([
    ["not a number", "wide", panelWidths.start],
    ["below the least", -50, panelWidths.least],
  ])(
    "starts at the start, or the least, where the width kept is %s",
    (_, kept, width) => {
      localStorage.clear();
      localStorage.setItem("fathom-test-panel-width", JSON.stringify(kept));
      layoutWide(1600);
      render(layout([one("Above", "above")]));
      expect(widthEdge().getAttribute("aria-valuenow")).toBe(String(width));
    },
  );

  it("is drawn, reported and stepped from as the room holds it, where the width kept is wider", async () => {
    // Given a width kept wider than a layout 800 pixels wide leaves the panel
    localStorage.clear();
    localStorage.setItem("fathom-test-panel-width", JSON.stringify(640));
    layoutWide(800);
    render(layout([one("Above", "above")]));
    const drawnWidth = 800 - panelWidths.least;
    expect(widthEdge().getAttribute("aria-valuenow")).toBe(String(drawnWidth));

    // When the edge is moved one step right
    widthEdge().focus();
    await userEvent.keyboard("{ArrowRight}");

    // Then the panel narrows a step from the width drawn
    expect(widthEdge().getAttribute("aria-valuenow")).toBe(
      String(drawnWidth - panelWidths.step),
    );
  });

  it("keeps only the heights that are weights above none", () => {
    expect(keptHeights("tall")).toEqual({});
    expect(keptHeights(null)).toEqual({});
    expect(
      keptHeights({ a: "tall", b: -1, c: 0, d: Infinity, e: 2.5 }),
    ).toEqual({ e: 2.5 });
  });
});

describe("an element the panels hold", () => {
  it("is given back once drawn, and is a fault before", () => {
    const element = document.createElement("div");
    expect(drawn(element)).toBe(element);
    expect(() => drawn(null)).toThrow("The side panel is not drawn.");
    expect(() => drawn(undefined)).toThrow("The side panel is not drawn.");
  });
});

describe("the room beside the panels", () => {
  it("is the same whether the page's scroll bar shows or not", () => {
    const withoutBar = roomWithoutScrollBar(1000, 1000, 1000);

    const withBar = roomWithoutScrollBar(985, 1000, 985);

    expect(withBar).toBe(withoutBar);
  });
});

describe("a side panel's frame", () => {
  const frame = (
    props: Partial<Parameters<typeof SidePanelFrame>[0]> = {},
    onClose = vi.fn(),
  ) => {
    render(
      <MantineProvider theme={testTheme}>
        <SidePanelFrame
          id="frame"
          titleId="frame-title"
          title="Sites"
          narrow={false}
          close={{ label: "Close sites", onClose }}
          {...props}
        >
          <button type="button">Inside</button>
        </SidePanelFrame>
      </MantineProvider>,
    );
    return onClose;
  };
  const follows = (first: Element, second: Element) =>
    (first.compareDocumentPosition(second) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0;

  it("puts its actions between the title and the close button", () => {
    frame({ actions: <button type="button">Edit sites</button> });

    const title = screen.getByRole("heading", { name: "Sites" });
    const action = screen.getByRole("button", { name: "Edit sites" });
    const close = screen.getByRole("button", { name: "Close sites" });

    expect(title.contains(action)).toBe(false);
    expect(follows(title, action)).toBe(true);
    expect(follows(action, close)).toBe(true);
  });

  it("puts its subtitle under the title, outside it and before what it holds", () => {
    frame({ subtitle: "Where people work" });

    const title = screen.getByRole("heading", { name: "Sites" });
    const subtitle = screen.getByText("Where people work");

    expect(title.contains(subtitle)).toBe(false);
    expect(follows(title, subtitle)).toBe(true);
    expect(
      follows(subtitle, screen.getByRole("button", { name: "Inside" })),
    ).toBe(true);
  });

  describe("the edge above what it holds", () => {
    const holding = (held: ReactNode) => {
      render(
        <MantineProvider theme={testTheme}>
          <SidePanelFrame
            id="frame"
            titleId="frame-title"
            title="Sites"
            subtitle="Where people work"
            narrow={false}
          >
            {held}
          </SidePanelFrame>
        </MantineProvider>,
      );
      return document.querySelector("#frame-title")?.closest("section")
        ?.lastElementChild as HTMLElement;
    };
    const scroll = (box: Element, top: number, left = 0) => {
      box.scrollTop = top;
      box.scrollLeft = left;
      fireEvent.scroll(box);
    };
    const edged = (body: HTMLElement) => body.hasAttribute("data-scrolled");

    it("shows while its scrolling box is scrolled, and goes once it is back at the top", () => {
      // Given a panel holding its rows in a scrolling box
      const body = holding(
        <div className={sidePanelScroll} data-testid="held" />,
      );
      const held = screen.getByTestId("held");
      expect(edged(body)).toBe(false);

      // When the box is scrolled down and back to the top
      scroll(held, 40);
      const whileScrolled = edged(body);
      scroll(held, 0);

      // Then the edge shows only while it was scrolled
      expect(whileScrolled).toBe(true);
      expect(edged(body)).toBe(false);
    });

    it("shows while the frame itself is scrolled", () => {
      // Given a panel whose rows sit in the frame
      const body = holding(<p>Rows</p>);

      // When the frame is scrolled down
      scroll(body, 40);

      // Then the edge shows
      expect(edged(body)).toBe(true);
    });

    it("stays as it is while a list or table inside scrolls", () => {
      // Given a scrolled panel holding a list in its box and a table of its own
      const body = holding(
        <>
          <div className={sidePanelScroll} data-testid="held">
            <div data-testid="list" />
          </div>
          <div data-testid="table" />
        </>,
      );
      scroll(screen.getByTestId("held"), 40);

      // When the list scrolls back to its top and the table sideways
      scroll(screen.getByTestId("list"), 0);
      scroll(screen.getByTestId("table"), 0, 30);

      // Then the edge still shows
      expect(edged(body)).toBe(true);
    });
  });

  it("draws a title's marks around its heading, leaving the heading named by the title alone", () => {
    frame({
      marked: (heading) => (
        <>
          <span>Draft</span>
          {heading}
          <span>Built in</span>
        </>
      ),
    });

    const title = screen.getByRole("heading", { name: "Sites" });

    expect(follows(screen.getByText("Draft"), title)).toBe(true);
    expect(follows(title, screen.getByText("Built in"))).toBe(true);
    expect(
      follows(
        screen.getByText("Built in"),
        screen.getByRole("button", { name: "Close sites" }),
      ),
    ).toBe(true);
  });

  it("closes with Esc from inside it", async () => {
    const onClose = frame();
    screen.getByRole("button", { name: "Inside" }).focus();

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes with Esc after a click on its empty space, where it shows no ring and is no Tab stop", async () => {
    const onClose = frame({ subtitle: "Where people work" });
    const panel = screen.getByRole("region", { name: "Sites" });

    await userEvent.click(screen.getByText("Where people work"));
    const focused = document.activeElement;
    await userEvent.keyboard("{Escape}");

    expect(focused).toBe(panel);
    expect(panel.tabIndex).toBe(-1);
    expect(panel.className).toContain("readFirst");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes only the panel clicked, of two in a stack", async () => {
    const onCloseSites = vi.fn();
    const onCloseTeams = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        {[
          { name: "Sites", onClose: onCloseSites },
          { name: "Teams", onClose: onCloseTeams },
        ].map(({ name, onClose }) => (
          <SidePanelFrame
            key={name}
            id={name}
            titleId={`${name}-title`}
            title={name}
            narrow={false}
            close={{ label: `Close ${name}`, onClose }}
          >
            {`Holds ${name}`}
          </SidePanelFrame>
        ))}
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("Holds Teams"));
    await userEvent.keyboard("{Escape}");

    expect(onCloseTeams).toHaveBeenCalledOnce();
    expect(onCloseSites).not.toHaveBeenCalled();
  });

  it("stays open on Esc after a click on its empty space while something is being written", async () => {
    const onClose = vi.fn();
    frame({
      subtitle: "Where people work",
      close: { label: "Close sites", onClose, byEscape: false },
    });

    await userEvent.click(screen.getByText("Where people work"));
    await userEvent.keyboard("{Escape}");

    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open on an Esc that closes a dropdown inside it", () => {
    const onClose = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <SidePanelFrame
          id="frame"
          titleId="frame-title"
          title="Sites"
          narrow={false}
          close={{ label: "Close sites", onClose }}
        >
          <input aria-label="Site" data-mantine-stop-propagation="true" />
        </SidePanelFrame>
      </MantineProvider>,
    );

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Site" }), {
      key: "Escape",
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes with Esc pressed on a non-HTML element inside it, such as a drawing", () => {
    const onClose = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <SidePanelFrame
          id="frame"
          titleId="frame-title"
          title="Sites"
          narrow={false}
          close={{ label: "Close sites", onClose }}
        >
          <svg data-testid="drawing" />
        </SidePanelFrame>
      </MantineProvider>,
    );

    fireEvent.keyDown(screen.getByTestId("drawing"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open on an Esc that something inside it has used", async () => {
    const onClose = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <SidePanelFrame
          id="frame"
          titleId="frame-title"
          title="Sites"
          narrow={false}
          close={{ label: "Close sites", onClose }}
        >
          <div
            onKeyDown={(event) => {
              event.preventDefault();
            }}
          >
            <button type="button">Inside</button>
          </div>
        </SidePanelFrame>
      </MantineProvider>,
    );
    screen.getByRole("button", { name: "Inside" }).focus();

    await userEvent.keyboard("{Escape}");

    expect(onClose).not.toHaveBeenCalled();
  });
});
