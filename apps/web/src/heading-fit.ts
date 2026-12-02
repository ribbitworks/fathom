// SPDX-License-Identifier: Apache-2.0

// Whether a tabbed page heading fits on one line, or its tabs take a line of their own, followed as
// the heading's width and what it holds change.

import { useLayoutEffect, useRef, useState } from "react";

// Taking the tabs onto their own line can bring a scroll bar, which takes back the room the heading
// had; so it goes back to one line only with this much room to spare, rather than flipping between
// the two.
export const oneLineSpare = 24;

// The width of boxes side by side with a gap between each.
export function rowWidth(widths: readonly number[], gap: number): number {
  if (widths.length === 0) return 0;
  return (
    widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1)
  );
}

// Whether the tabs take a line of their own, given the heading's width, the width its one line
// needs, and where they are now. A heading not drawn, such as on a page not shown, has no width and
// stays as it is.
export function tabsOnOwnLine(
  room: number,
  oneLine: number,
  onOwnLine: boolean,
): boolean {
  if (room === 0) return onOwnLine;
  return onOwnLine ? room < oneLine + oneLineSpare : room < oneLine;
}

const widthOf = (element: Element) => element.getBoundingClientRect().width;

const gapOf = (element: Element) =>
  Number.parseFloat(getComputedStyle(element).columnGap) || 0;

// The tabs' width side by side, however they are laid out now.
function tabsWidth(tabs: HTMLElement): number {
  const list = tabs.querySelector('[role="tablist"]');
  if (list === null) return widthOf(tabs);
  return rowWidth([...list.children].map(widthOf), gapOf(list));
}

// The width the heading needs to hold all it holds on one line, each part at its whole width.
function oneLineWidth(parts: HeadingElements): number {
  const { heading, words, start, tabs, actions } = parts;
  const startWidths = [...start.children].map((part) => {
    if (part.contains(words)) return widthOf(words);
    if (part === tabs) return tabsWidth(tabs);
    return widthOf(part);
  });
  return rowWidth(
    [rowWidth(startWidths, gapOf(start)), widthOf(actions)],
    gapOf(heading),
  );
}

interface HeadingElements {
  heading: HTMLElement;
  // The title's words, whose width is the title's whole width however it is cut short.
  words: HTMLElement;
  // Holds the title, what is beside it and the tabs, all on one line.
  start: HTMLElement;
  tabs: HTMLElement;
  actions: HTMLElement;
}

// Measured before the heading is first painted, so it never shows a line it then leaves, and again
// whenever the heading or a part of it changes size.
export function useTabsOnOwnLine(tabbed: boolean) {
  const [onOwnLine, setOnOwnLine] = useState(false);
  const headingRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLSpanElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tabbed) return;
    // A tabbed heading draws every part.
    const elements = {
      heading: headingRef.current,
      words: wordsRef.current,
      start: startRef.current,
      tabs: tabsRef.current,
      actions: actionsRef.current,
    } as HeadingElements;
    const measure = () => {
      const oneLine = oneLineWidth(elements);
      setOnOwnLine((now) =>
        tabsOnOwnLine(widthOf(elements.heading), oneLine, now),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    // Every part whose size can change, each tab too, such as a count in its name.
    for (const element of [
      elements.heading,
      elements.actions,
      ...elements.start.children,
      ...elements.tabs.querySelectorAll('[role="tablist"], [role="tab"]'),
    ]) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [tabbed]);
  return {
    tabsOnOwnLine: tabbed && onOwnLine,
    headingRef,
    wordsRef,
    startRef,
    tabsRef,
    actionsRef,
  };
}
