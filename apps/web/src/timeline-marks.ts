// SPDX-License-Identifier: Apache-2.0

// A timeline's marks from the keyboard, such as a release's bar or a date's diamond: one Tab stop, with
// the arrow keys, Home and End moving among them.

import {
  createContext,
  type KeyboardEvent,
  useContext,
  useId,
  useLayoutEffect,
} from "react";
import { type TabStop, tabStop, useIsTabStop } from "./tab-stop.ts";
import { markMove, moveKeys } from "./timeline.ts";

interface MarkStops {
  stop: TabStop;
  focus: (id: string) => void;
  // Keeps the stop on the mark last focused while it is drawn in the view, or else on the first.
  settle: (view: Element) => void;
}

export function markStops(): MarkStops {
  const stop = tabStop();
  let focused = "";
  return {
    stop,
    focus: (id) => {
      focused = id;
      stop.set(id);
    },
    settle: (view) => {
      const mark =
        view.querySelector<HTMLElement>(`[data-timeline-mark="${focused}"]`) ??
        view.querySelector<HTMLElement>("[data-timeline-mark]");
      stop.set(mark?.dataset.timelineMark);
    },
  };
}

// The stops of the timeline around its marks, given by TimelineView, which alone draws them.
export const Marks = createContext<MarkStops | undefined>(undefined);

// Moves focus to the mark a key asks for, among the timeline's lanes as drawn.
function moveAmongMarks(event: KeyboardEvent<HTMLElement>) {
  // With Alt, Ctrl or Cmd held, a key is the browser's, such as Alt+Left for Back.
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (!moveKeys.has(event.key)) return;
  const from = event.currentTarget;
  const lanes = new Map<Element | null, HTMLElement[]>();
  (from.closest("[data-timeline-view]") as Element)
    .querySelectorAll<HTMLElement>("[data-timeline-mark]")
    .forEach((mark) => {
      const lane = mark.closest("ul");
      const marks = lanes.get(lane);
      if (marks === undefined) lanes.set(lane, [mark]);
      else marks.push(mark);
    });
  const to = markMove(
    [...lanes.values()],
    from,
    event.key,
    (mark) => mark.getBoundingClientRect().left,
  );
  if (to === undefined) return;
  event.preventDefault();
  to.focus();
}

// What makes an element one of its timeline's marks.
export function useTimelineMark() {
  const id = useId();
  const { stop, focus } = useContext(Marks) as MarkStops;
  const reached = useIsTabStop(stop, id);
  // A row drawn as it nears the view may hold the timeline's first mark.
  useLayoutEffect(() => {
    if (stop.get() === undefined) stop.set(id);
  }, [stop, id]);
  return {
    tabIndex: reached ? 0 : -1,
    "data-timeline-mark": id,
    "aria-keyshortcuts": "ArrowLeft ArrowRight ArrowUp ArrowDown Home End",
    onFocus: () => {
      focus(id);
    },
    onKeyDown: moveAmongMarks,
  };
}
