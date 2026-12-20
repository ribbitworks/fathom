// SPDX-License-Identifier: Apache-2.0

// Tests of a page heading's tabs and switch: beside the title while the heading holds them all on one
// line, and on a line of their own once it can't, followed as the heading changes width.

import { MantineProvider } from "@mantine/core";
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import headerClasses from "./page-header.module.css";
import { HeadingTabs, PageHeader } from "./page-header.tsx";
import { testTheme } from "./test-support.tsx";

const tabs = (
  <HeadingTabs
    id="fictional-tabs"
    label="Fictional tabs"
    tabs={[
      { value: "first", label: "First" },
      { value: "second", label: "Second" },
    ]}
    tab="first"
    onTab={() => undefined}
  />
);

const ownLineClass = `.${String(headerClasses.tabsOnOwnLine)}`;

// Each part's width: the title's words `sizes.words` pixels, 120 unless given, each tab 60, the
// actions `sizes.actions`, 40 unless given, another tab's actions `sizes.wider`, and anything beside
// the title 50, or the room kept for it, so one line needs 280 pixels with no gaps, or 330 with
// something beside the title, in a heading `sizes.heading` wide. Each part is found by what it
// shows, so a wrapper in the markup changes nothing.
function laidOut(
  sizes: { heading: number; words?: number; actions?: number; wider?: number },
  gap = "normal",
) {
  const watchers: (() => void)[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(onResize: () => void) {
        watchers.push(onResize);
      }
      observe() {}
      disconnect() {}
    },
  );
  const titleWords = (element: Element, title: Element) =>
    title.contains(element) &&
    element.textContent === title.textContent &&
    [...element.children].every(
      (child) => child.textContent !== title.textContent,
    );
  const widthOf = (element: Element) => {
    const title = screen.getByRole("heading");
    const action = screen.getByRole("button", { name: "Fictional action" });
    if (titleWords(element, title)) return sizes.words ?? 120;
    if (element.textContent === "Fictional wider action")
      return sizes.wider ?? 0;
    if (element.getAttribute("role") === "tab") return 60;
    // The switch, or the room kept for it.
    if (
      element.hasAttribute("data-beside") ||
      element.firstElementChild?.hasAttribute("data-beside") === true
    )
      return 50;
    if (!element.contains(action)) return 0;
    return element.contains(title) ? sizes.heading : (sizes.actions ?? 40);
  };
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return { width: widthOf(this) } as DOMRect;
    },
  );
  const gaps = document.createElement("style");
  gaps.dataset.gaps = "";
  gaps.textContent = `* { column-gap: ${gap}; }`;
  document.head.append(gaps);
  return {
    resized: () => {
      act(() => {
        for (const watcher of watchers) watcher();
      });
    },
  };
}

const heading = (given: {
  title?: string;
  tabs?: ReactNode;
  beside?: ReactNode;
  tabActions?: readonly ReactNode[];
  tabSwitch?: ReactNode;
}) => (
  <MantineProvider theme={testTheme}>
    <PageHeader
      title="Fictional Page"
      action={<button type="button">Fictional action</button>}
      {...given}
    />
  </MantineProvider>
);

const renderHeading = (given: {
  tabs?: ReactNode;
  beside?: ReactNode;
  tabActions?: readonly ReactNode[];
  tabSwitch?: ReactNode;
}) => {
  render(heading(given));
  return screen.getByRole("heading", { name: "Fictional Page" });
};

const tabsOnOwnLine = (title: HTMLElement) =>
  title.closest(ownLineClass) !== null;

const simulatedFonts = Object.getOwnPropertyDescriptor(document, "fonts") ?? {};

describe("a page heading's tabs and switch", () => {
  afterEach(() => {
    document.head.querySelector("style[data-gaps]")?.remove();
    Object.defineProperty(document, "fonts", simulatedFonts);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the tabs beside the title while the heading holds all on one line", () => {
    laidOut({ heading: 280 });
    const title = renderHeading({ tabs });
    expect(tabsOnOwnLine(title)).toBe(false);
    expect(
      screen
        .getByRole("tablist", { name: "Fictional tabs" })
        .closest(`.${String(headerClasses.tabs)}`)?.parentElement,
    ).toBe(title.parentElement);
  });

  it("puts the tabs on a line of their own once the heading can't hold all on one line", () => {
    laidOut({ heading: 279 });
    expect(tabsOnOwnLine(renderHeading({ tabs }))).toBe(true);
  });

  it("counts what is beside the title", () => {
    laidOut({ heading: 329 });
    expect(
      tabsOnOwnLine(
        renderHeading({ tabs, beside: <span data-beside>Beside</span> }),
      ),
    ).toBe(true);
  });

  it("counts the gaps between the parts and between the tabs", () => {
    laidOut({ heading: 300 }, "8px");
    expect(tabsOnOwnLine(renderHeading({ tabs }))).toBe(true);
  });

  it("follows the heading as it narrows", () => {
    // Given a heading that holds all on one line
    const sizes = { heading: 400 };
    const { resized } = laidOut(sizes);
    const title = renderHeading({ tabs });

    // When it narrows past what one line needs
    sizes.heading = 200;
    resized();

    // Then the tabs take a line of their own
    expect(tabsOnOwnLine(title)).toBe(true);
  });

  it("brings the tabs back beside a title that becomes short enough", () => {
    // Given tabs on a line of their own, under a title too long for one line
    const sizes = { heading: 279, words: 120 };
    laidOut(sizes);
    const { rerender } = render(heading({ tabs }));

    // When the title changes to one that leaves room to spare, which no box around it reports
    sizes.words = 60;
    rerender(heading({ tabs, title: "Fictional" }));

    // Then the tabs go back beside the title
    expect(
      tabsOnOwnLine(screen.getByRole("heading", { name: "Fictional" })),
    ).toBe(false);
  });

  it("keeps the tabs on the line another tab's wider actions need", () => {
    laidOut({ heading: 300, wider: 70 });
    expect(
      tabsOnOwnLine(
        renderHeading({
          tabs,
          tabActions: [
            <button key="wider" type="button">
              Fictional wider action
            </button>,
          ],
        }),
      ),
    ).toBe(true);
  });

  it("keeps the tabs on their own line after wider actions go", () => {
    // Given tabs on a line of their own beside actions too wide for one line
    const sizes = { heading: 300, actions: 70 };
    const { resized } = laidOut(sizes);
    const title = renderHeading({ tabs });

    // When the actions narrow, such as on another tab, leaving room to spare
    sizes.actions = 40;
    sizes.heading = 320;
    resized();

    // Then the tabs stay on their own line
    expect(tabsOnOwnLine(title)).toBe(true);
  });

  it("forgets actions measured wider before the web font loaded", async () => {
    // Given tabs on a line of their own beside actions measured in the fallback font
    let loaded = () => {};
    const ready = new Promise<void>((resolve) => {
      loaded = resolve;
    });
    Object.defineProperty(document, "fonts", {
      value: { ready },
      configurable: true,
    });
    const sizes = { heading: 300, actions: 70 };
    laidOut(sizes);
    const title = renderHeading({ tabs });
    expect(tabsOnOwnLine(title)).toBe(true);

    // When the web font loads, narrowing the actions and leaving room to spare
    sizes.actions = 40;
    sizes.heading = 320;
    await act(async () => {
      loaded();
      await ready;
    });

    // Then the tabs go back beside the title
    expect(tabsOnOwnLine(title)).toBe(false);
  });

  it("fits the tabs in a browser that can't say when its fonts load", () => {
    Reflect.deleteProperty(document, "fonts");
    laidOut({ heading: 280 });
    expect(tabsOnOwnLine(renderHeading({ tabs }))).toBe(false);
  });

  it("keeps another tab's actions from assistive technology and the keyboard", () => {
    laidOut({ heading: 400 });
    renderHeading({
      tabs,
      tabActions: [
        <button key="wider" type="button">
          Fictional wider action
        </button>,
      ],
    });
    expect(
      screen.queryByRole("button", { name: "Fictional wider action" }),
    ).toBeNull();
    expect(
      screen.getByText("Fictional wider action").closest("[inert]"),
    ).not.toBeNull();
  });

  it("keeps a tab's switch held for its room from assistive technology and the keyboard", () => {
    laidOut({ heading: 400 });
    renderHeading({
      tabs,
      tabSwitch: <button type="button">Fictional switch</button>,
    });
    expect(
      screen.queryByRole("button", { name: "Fictional switch" }),
    ).toBeNull();
    expect(
      screen.getByText("Fictional switch").closest("[inert]"),
    ).not.toBeNull();
  });

  it("counts the switch once where a tab shows it", () => {
    laidOut({ heading: 330 });
    expect(
      tabsOnOwnLine(
        renderHeading({
          tabs,
          beside: <span data-beside>Beside</span>,
          tabSwitch: <span data-beside>Beside</span>,
        }),
      ),
    ).toBe(false);
  });

  it("leaves a heading without tabs on one line", () => {
    laidOut({ heading: 100 });
    expect(tabsOnOwnLine(renderHeading({}))).toBe(false);
  });

  it("draws the switch after the tabs, so it goes where they go", () => {
    laidOut({ heading: 400 });
    renderHeading({ tabs, beside: <span data-beside>Beside</span> });
    expect(
      screen
        .getByText("Beside")
        .previousElementSibling?.querySelector('[role="tablist"]'),
    ).not.toBeNull();
  });

  it("puts a switch without tabs on a line of its own once the heading can't hold it", () => {
    // One line needs 210: the title's 120, the switch's 50 and the actions' 40
    laidOut({ heading: 209 });
    expect(
      tabsOnOwnLine(renderHeading({ beside: <span data-beside>Beside</span> })),
    ).toBe(true);
  });

  it("keeps a switch without tabs beside the title while it fits", () => {
    laidOut({ heading: 210 });
    expect(
      tabsOnOwnLine(renderHeading({ beside: <span data-beside>Beside</span> })),
    ).toBe(false);
  });

  it("gives no line to a switch that draws nothing", () => {
    const Nothing = () => null;
    laidOut({ heading: 100 });
    expect(tabsOnOwnLine(renderHeading({ beside: <Nothing /> }))).toBe(false);
  });

  it("takes the line a tab's switch needs on a tab without it", () => {
    laidOut({ heading: 329 });
    expect(
      tabsOnOwnLine(
        renderHeading({
          tabs,
          tabSwitch: <span data-beside>Beside</span>,
        }),
      ),
    ).toBe(true);
  });

  it("gives up the line a switch without tabs took once it goes", () => {
    // Given a switch without tabs on a line of its own
    const Nothing = () => null;
    const { resized } = laidOut({ heading: 209 });
    const { rerender } = render(
      heading({ beside: <span data-beside>Beside</span> }),
    );

    // When the switch draws nothing, such as with the last date column hidden
    rerender(heading({ beside: <Nothing /> }));
    resized();

    // Then the heading is one line again
    expect(
      tabsOnOwnLine(screen.getByRole("heading", { name: "Fictional Page" })),
    ).toBe(false);
  });

  it("keeps the title's whole width, so it is never cut to less than a few letters", () => {
    laidOut({ heading: 400, words: 90 });
    const title = renderHeading({});
    expect(
      title.closest(`.${String(headerClasses.heading)}`)?.getAttribute("style"),
    ).toContain("--title-whole: 90px");
  });
});

describe("a page's heading tabs", () => {
  it("open another tab, and leave the open one as it is when it is selected again", () => {
    // Given the first of two tabs open
    const onTab = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <HeadingTabs
          id="fictional-tabs"
          label="Fictional tabs"
          tabs={[
            { value: "first", label: "First" },
            { value: "second", label: "Second" },
          ]}
          tab="first"
          onTab={onTab}
        />
      </MantineProvider>,
    );

    // When the open tab is selected, then the other
    act(() => {
      screen.getByRole("tab", { name: "First" }).click();
    });
    act(() => {
      screen.getByRole("tab", { name: "Second" }).click();
    });

    // Then only the other is opened
    expect(onTab.mock.calls).toEqual([["second"]]);
  });
});
