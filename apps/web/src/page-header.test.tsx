// SPDX-License-Identifier: Apache-2.0

// Tests of a page heading's tabs: beside the title while the heading holds them all on one line, and
// on a line of their own once it can't, followed as the heading changes width.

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

// Each part's width: the title's words 120 pixels, each tab 60, tabs given without a tab list 70,
// the actions 40 and anything beside the title 50, so one line needs 280 pixels with no gaps, or 330
// with something beside the title, in a heading `room.width` wide.
function laidOut(room: { width: number }, gap = "normal") {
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
  const widthOf = (element: Element) => {
    if (element.parentElement?.tagName === "H1") return 120;
    if (element.getAttribute("role") === "tab") return 60;
    if (element.getAttribute("data-beside") !== null) return 50;
    if (element.classList.contains(String(headerClasses.tabs))) return 70;
    if (element.querySelector(":scope > * > h1") !== null) return room.width;
    if (element.previousElementSibling?.querySelector(":scope > h1") != null)
      return 40;
    return 0;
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

const renderHeading = (given: { tabs?: ReactNode; beside?: ReactNode }) => {
  render(
    <MantineProvider theme={testTheme}>
      <PageHeader title="Fictional Page" {...given} />
    </MantineProvider>,
  );
  return screen.getByRole("heading", { name: "Fictional Page" });
};

const tabsOnOwnLine = (title: HTMLElement) =>
  title.closest(ownLineClass) !== null;

describe("a page heading's tabs", () => {
  afterEach(() => {
    document.head.querySelector("style[data-gaps]")?.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the tabs beside the title while the heading holds all on one line", () => {
    laidOut({ width: 280 });
    const title = renderHeading({ tabs });
    expect(tabsOnOwnLine(title)).toBe(false);
    expect(
      screen
        .getByRole("tablist", { name: "Fictional tabs" })
        .closest(`.${String(headerClasses.tabs)}`)?.parentElement,
    ).toBe(title.parentElement);
  });

  it("puts the tabs on a line of their own once the heading can't hold all on one line", () => {
    laidOut({ width: 279 });
    expect(tabsOnOwnLine(renderHeading({ tabs }))).toBe(true);
  });

  it("counts what is beside the title", () => {
    laidOut({ width: 329 });
    expect(
      tabsOnOwnLine(
        renderHeading({ tabs, beside: <span data-beside>Beside</span> }),
      ),
    ).toBe(true);
  });

  it("counts the gaps between the parts and between the tabs", () => {
    laidOut({ width: 300 }, "8px");
    expect(tabsOnOwnLine(renderHeading({ tabs }))).toBe(true);
  });

  it("counts tabs given without a tab list at their own width", () => {
    laidOut({ width: 229 });
    expect(tabsOnOwnLine(renderHeading({ tabs: <span>Plain</span> }))).toBe(
      true,
    );
  });

  it("follows the heading as it narrows", () => {
    // Given a heading that holds all on one line
    const room = { width: 400 };
    const { resized } = laidOut(room);
    const title = renderHeading({ tabs });

    // When it narrows past what one line needs
    room.width = 200;
    resized();

    // Then the tabs take a line of their own
    expect(tabsOnOwnLine(title)).toBe(true);
  });

  it("leaves a heading without tabs on one line", () => {
    laidOut({ width: 100 });
    expect(tabsOnOwnLine(renderHeading({}))).toBe(false);
  });
});
