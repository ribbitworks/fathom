// SPDX-License-Identifier: Apache-2.0

// A timeline's row, drawn whole once it nears the view and kept drawn after, so a timeline of many
// rows, such as a table's with all its rows on it, draws as fast as one of a screenful. Until then it
// stands as its name in words, so every row is read out and found by the browser's Find.

import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { timelineClasses } from "./page-styles.ts";
import { joined } from "./side-panel.tsx";
import { MarkRow } from "./status-mark.tsx";

// How far beyond the view lanes are drawn ahead, so scrolling and the arrow keys find them ready.
const ahead = 800;

// Whether an element is within reach of the view it scrolls in.
const within = (element: Element, view: Element) => {
  const box = element.getBoundingClientRect();
  const shown = view.getBoundingClientRect();
  return box.bottom >= shown.top - ahead && box.top <= shown.bottom + ahead;
};

// Marks the scrolling view a timeline's rows come into, which their lanes find from where they are,
// since an ancestor's own reference isn't set yet while its children are first laid out.
export const timelineView = { "data-timeline-view": true };

export function NearRow({
  name,
  label,
  lanes,
  trackStyle,
  onContextMenu,
}: {
  name: string;
  label: ReactNode;
  // Its lanes, made only once drawn.
  lanes: () => ReactNode;
  trackStyle: CSSProperties;
  onContextMenu?: ((event: MouseEvent) => void) | undefined;
}) {
  const row = useRef<HTMLLIElement>(null);
  // Without a way to watch the view, as in tests, every row's lanes are drawn at once.
  const [near, setNear] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  // Those in reach as the timeline is first drawn are drawn before it shows, so no row shows empty.
  useLayoutEffect(() => {
    // Set before its effects run.
    const element = row.current as HTMLLIElement;
    const root = element.closest("[data-timeline-view]");
    if (!near && root !== null && within(element, root)) {
      setNear(true);
    }
  }, [near]);
  useEffect(() => {
    const element = row.current;
    if (near || element === null) return;
    const watching = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) {
          setNear(true);
        }
      },
      {
        root: element.closest("[data-timeline-view]"),
        rootMargin: `${String(ahead)}px 0px`,
      },
    );
    watching.observe(element);
    return () => {
      watching.disconnect();
    };
  }, [near]);
  return (
    <li
      ref={row}
      className={timelineClasses.timelineRow}
      onContextMenu={onContextMenu}
    >
      <div className={timelineClasses.timelineLabel}>
        <MarkRow className={timelineClasses.timelineLabelLine}>
          {near ? (
            label
          ) : (
            <span className={timelineClasses.timelineAheadName}>{name}</span>
          )}
        </MarkRow>
      </div>
      <div
        className={joined(
          timelineClasses.timelineTrack,
          !near && timelineClasses.timelineAhead,
        )}
        style={trackStyle}
      >
        {near && lanes()}
      </div>
    </li>
  );
}
