// SPDX-License-Identifier: Apache-2.0

// Whether a tabbed page heading fits on one line, or its tabs take a line of their own, followed as
// the heading's width and what it holds change.

import { useLayoutEffect, useRef, useState } from "react";

// Taking the tabs onto their own line can bring a scroll bar, which takes back the room the heading
// had; so it goes back to one line only with this much room to spare, rather than flipping between
// the two.
export const oneLineSpare = 24;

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

// The tabs' width side by side, however they are laid out now. Only tabs in a tab list count: the box
// around the tabs spans the whole heading once they are on their own line.
const tabsWidth = (tabs: HTMLElement) =>
  [...tabs.querySelectorAll('[role="tablist"]')].reduce(
    (sum, list) => sum + rowWidth([...list.children].map(widthOf), gapOf(list)),
    0,
  );

// The width the heading needs to hold all it holds on one line, each part at its whole width, with
// its actions as wide as `actionsWidth`.
function oneLineWidth(parts: HeadingElements, actionsWidth: number): number {
  const { heading, words, start, tabs } = parts;
  const startWidths = [...start.children].map((part) => {
    if (part.contains(words)) return widthOf(words);
    if (part === tabs) return tabsWidth(tabs);
    return widthOf(part);
  });
  return rowWidth(
    [rowWidth(startWidths, gapOf(start)), actionsWidth],
    gapOf(heading),
  );
}

interface HeadingElements {
  heading: HTMLElement;
  // The title's words, whose width is the title's whole width however it is cut short.
  words: HTMLElement;
  start: HTMLElement;
  tabs: HTMLElement;
}

// Measured before the heading is first painted, so it never shows a line it then leaves, again
// whenever the heading or a part of it changes size, and again when the title's words change, since
// the box around them doesn't change size while the tabs are on their own line. The actions count at
// the widest of every tab's and of all shown since the page opened, so switching tabs, or ticking
// rows and then switching, never moves the tabs.
export function useTabsOnOwnLine({
  tabbed,
  title,
  marked,
}: {
  tabbed: boolean;
  title: string;
  marked: boolean;
}) {
  const [onOwnLine, setOnOwnLine] = useState(false);
  const headingRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLSpanElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const tabActionsRef = useRef<HTMLDivElement>(null);
  const widestActions = useRef(0);
  useLayoutEffect(() => {
    const heading = headingRef.current;
    const words = wordsRef.current;
    const start = startRef.current;
    const actions = actionsRef.current;
    const tabActions = tabActionsRef.current;
    const tabs = tabsRef.current;
    if (
      heading === null ||
      words === null ||
      start === null ||
      actions === null ||
      tabActions === null ||
      tabs === null
    )
      return;
    const elements: HeadingElements = { heading, words, start, tabs };
    const measure = () => {
      widestActions.current = Math.max(
        widestActions.current,
        widthOf(actions),
        widthOf(tabActions),
      );
      const oneLine = oneLineWidth(elements, widestActions.current);
      setOnOwnLine((now) => tabsOnOwnLine(widthOf(heading), oneLine, now));
    };
    measure();
    const observer = new ResizeObserver(measure);
    // Every part whose size can change, each tab too, such as a count in its name.
    for (const element of [
      heading,
      actions,
      tabActions,
      ...start.children,
      ...tabs.querySelectorAll('[role="tablist"], [role="tab"]'),
    ]) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [tabbed, title, marked]);
  return {
    tabsOnOwnLine: tabbed && onOwnLine,
    headingRef,
    wordsRef,
    startRef,
    tabsRef,
    actionsRef,
    tabActionsRef,
  };
}
