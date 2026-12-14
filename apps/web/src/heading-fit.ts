// SPDX-License-Identifier: Apache-2.0

// Whether a page heading fits on one line, or its tabs and switch take a line of their own, followed
// as the heading's width and what it holds change.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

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

const listsWidth = (element: Element) =>
  [...element.querySelectorAll('[role="tablist"]')].reduce(
    (sum, list) => sum + rowWidth([...list.children].map(widthOf), gapOf(list)),
    0,
  );

// What follows the title side by side, however it is laid out now: the tabs by their tab list, as
// the box around them spans the whole heading once on their own line, and the switch, or the room
// kept for it, by its own width.
const followsWidth = (follows: HTMLElement): number =>
  rowWidth(
    [
      listsWidth(follows),
      ...[...follows.children]
        .filter((part) => part.querySelector('[role="tablist"]') === null)
        .map(widthOf),
    ].filter((width) => width > 0),
    gapOf(follows),
  );

// The actions' width on one line, however they wrap now.
function oneLineActionsWidth(actions: HTMLElement): number {
  const width = actions.style.width;
  actions.style.width = "max-content";
  const whole = widthOf(actions);
  actions.style.width = width;
  return whole;
}

// The width the heading needs to hold its title, what follows it, `following` wide, and its actions,
// `actionsWidth` wide, on one line, each at its whole width.
function oneLineWidth(
  { heading, words, start }: HeadingElements,
  following: number,
  actionsWidth: number,
): number {
  return rowWidth(
    [rowWidth([widthOf(words), following], gapOf(start)), actionsWidth],
    gapOf(heading),
  );
}

interface HeadingElements {
  heading: HTMLElement;
  // The title's words, whose width is the title's whole width however it is cut short.
  words: HTMLElement;
  start: HTMLElement;
}

// Measured before first paint, and again on a title change, which no observed box reports. The
// title's whole width is kept on the heading as --title-whole, so it is never cut to less than a few
// letters.
export function useTabsOnOwnLine({
  follows,
  title,
  marked,
}: {
  // Whether tabs or a switch follow the title.
  follows: boolean;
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
  const [fontsLoaded, setFontsLoaded] = useState(false);
  useEffect(() => {
    if (!("fonts" in document)) return;
    void document.fonts.ready.then(() => {
      // Widths taken in the fallback font, before the web font loaded, are not kept.
      widestActions.current = 0;
      setFontsLoaded(true);
    });
  }, []);
  useLayoutEffect(() => {
    // Set before its effects run: every heading draws these parts.
    const heading = headingRef.current as HTMLDivElement;
    const words = wordsRef.current as HTMLSpanElement;
    const start = startRef.current as HTMLDivElement;
    const actions = actionsRef.current as HTMLDivElement;
    const follows = tabsRef.current;
    const tabActions = tabActionsRef.current;
    const measure = () => {
      heading.style.setProperty("--title-whole", `${String(widthOf(words))}px`);
      if (follows === null) return;
      widestActions.current = Math.max(
        widestActions.current,
        oneLineActionsWidth(actions),
        tabActions === null ? 0 : widthOf(tabActions),
      );
      const following = followsWidth(follows);
      // A switch drawing nothing needs no line.
      if (following === 0) {
        setOnOwnLine(false);
        return;
      }
      const oneLine = oneLineWidth(
        { heading, words, start },
        following,
        widestActions.current,
      );
      setOnOwnLine((now) => tabsOnOwnLine(widthOf(heading), oneLine, now));
    };
    measure();
    const observer = new ResizeObserver(measure);
    // Every part whose size can change, each tab too, such as a count in its name.
    for (const element of [
      heading,
      actions,
      ...(tabActions === null ? [] : [tabActions]),
      ...start.children,
      ...(follows === null
        ? []
        : [
            ...follows.children,
            ...follows.querySelectorAll('[role="tablist"], [role="tab"]'),
          ]),
    ]) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [follows, title, marked, fontsLoaded]);
  return {
    tabsOnOwnLine: follows && onOwnLine,
    headingRef,
    wordsRef,
    startRef,
    tabsRef,
    actionsRef,
    tabActionsRef,
  };
}
