// SPDX-License-Identifier: Apache-2.0

// A long table's rows drawn only while in view, with the room of the others kept by empty rows
// between them.

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import {
  type DrawnPiece,
  drawnPieces,
  estimatedRowHeight,
  offsetsOf,
  rowOverscan,
  type Span,
  shiftAbove,
  spanInView,
  spanToDraw,
} from "./drawn-range.ts";
import type { Place, PlaceStore } from "./grid-places.ts";
import { recordTableClasses } from "./page-styles.ts";

// The attribute on each row's first line, naming the row by its index, which its height is
// measured from, and the one on the room between rows.
export const blockAttribute = "data-block";
const gapAttribute = "data-gap";

// The height of each row drawn, from where its first line starts to where the next row's, or the
// room after it, starts.
function drawnSizes(body: HTMLElement): Map<number, number> {
  const lines = [...body.children] as HTMLElement[];
  const sizes = new Map<number, number>();
  let started: { index: number; top: number } | undefined;
  const endAt = (top: number) => {
    if (started !== undefined) sizes.set(started.index, top - started.top);
    started = undefined;
  };
  for (const line of lines) {
    const block = line.getAttribute(blockAttribute);
    if (block !== null) {
      endAt(line.offsetTop);
      started = { index: Number(block), top: line.offsetTop };
    } else if (line.hasAttribute(gapAttribute)) {
      endAt(line.offsetTop);
    }
  }
  endAt(body.offsetTop + body.offsetHeight);
  return sizes;
}

// Each row's height: as measured, or, until it has been, the mean of those that have been.
function sizesFor(
  keys: readonly string[],
  measured: ReadonlyMap<string, number>,
): number[] {
  const known = [...measured.values()];
  const mean =
    known.length === 0
      ? estimatedRowHeight
      : known.reduce((sum, size) => sum + size, 0) / known.length;
  return keys.map((key) => measured.get(key) ?? mean);
}

// How far the box scrolls.
const furthest = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.clientHeight;

const sameSpan = (first: Span, second: Span) =>
  first.start === second.start && first.end === second.end;

// A row's height for the first drawing, taken as tall so that few more are drawn than fit. Where too
// few are, the rest are drawn before any show.
const firstRowHeight = 50;

// Before the table is laid out: as many rows as the window might hold, from the first.
const firstSpan = (count: number): Span => ({
  start: 0,
  end: Math.min(count, Math.ceil(window.innerHeight / firstRowHeight)),
});

// The rows drawn in order, with the room of those between them that are not.
function withGaps(
  pieces: readonly DrawnPiece[],
  lines: readonly ReactNode[][],
  columns: number,
): ReactNode[] {
  const body: ReactNode[] = [];
  let drawnAt = 0;
  let rowAt = 0;
  for (const { item, gap } of pieces) {
    if (item === undefined) {
      rowAt += gap.count;
      body.push(
        <tr
          key={`gap-${String(rowAt)}`}
          aria-hidden="true"
          className={recordTableClasses.drawnGap}
          {...{ [gapAttribute]: "" }}
        >
          <td colSpan={columns} style={{ height: gap.size }} />
        </tr>,
      );
    } else {
      rowAt = item + 1;
      body.push(...(lines.at(drawnAt) as ReactNode[]));
      drawnAt += 1;
    }
  }
  return body;
}

export function RowsInView({
  scrollRef,
  box,
  keys,
  columns,
  activeAt,
  activeRow,
  held,
  draw,
  onShown,
}: {
  // The table's scrolling box, and the box once drawn, which measures the rows once it is.
  scrollRef: RefObject<HTMLDivElement | null>;
  box: HTMLDivElement | null;
  // Each row's key, by index.
  keys: readonly string[];
  // How many columns the room between rows spans.
  columns: number;
  // The table's selected cell, whose row is always drawn, so it keeps its place in the tab order.
  activeAt: PlaceStore;
  activeRow: (place: Place | undefined) => number;
  // Other rows always drawn, such as the one being edited and the one whose menu is open.
  held: readonly (number | undefined)[];
  // Draws the rows given, by index, each as its lines.
  draw: (items: readonly number[]) => ReactNode[][];
  // Told the lines drawn once they are on screen.
  onShown: (lines: readonly ReactNode[][]) => void;
}) {
  const count = keys.length;
  const [sizes, setSizes] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  // The rows drawn, or none named while every row is: in a box with no height, as where nothing is
  // laid out. A box on screen has none only for a moment, such as while its page is hidden, when
  // drawing every row shows nothing wrong.
  const [span, setSpan] = useState<Span | undefined>(() => firstSpan(count));
  const [printing, setPrinting] = useState(false);
  // Counts the rows' heights changing without a drawing, such as words wrapping anew, so they are
  // measured again.
  const [, setResized] = useState(0);
  const offsets = useMemo(
    () => offsetsOf(sizesFor(keys, sizes)),
    [keys, sizes],
  );
  const shown =
    printing || span === undefined ? { start: 0, end: count } : span;
  const activeOutside = useSyncExternalStore(activeAt.subscribe, () => {
    const row = activeRow(activeAt.get());
    return row >= shown.start && row < shown.end ? undefined : row;
  });
  const pieces = drawnPieces(
    offsets,
    shown,
    [activeOutside, ...held].filter((row) => row !== undefined),
  );
  // Drawn again only as the table is, or as other rows come into view, not as heights are measured.
  const items = String(pieces.flatMap(({ item }) => item ?? []));
  const lines = useMemo(
    () => draw(items === "" ? [] : items.split(",").map(Number)),
    [draw, items],
  );
  const body = withGaps(pieces, lines, columns);

  // What the rows in view are found from outside a drawing, as last drawn.
  const latest = useRef({ offsets, count });
  // Where the table was scrolled to, whether that was its end, and the rows' places as drawn, while
  // heights newly measured are drawn, to keep the row at the top where it is, or the end in view.
  const correction = useRef<{
    before: number[];
    scrollTop: number;
    atEnd: boolean;
  }>(undefined);
  const recompute = useCallback((scroller: HTMLDivElement) => {
    const rows = scroller.querySelector("tbody") as HTMLTableSectionElement;
    if (scroller.clientHeight === 0) {
      setSpan(undefined);
      return;
    }
    const visible = spanInView(latest.current.offsets, {
      from: scroller.scrollTop - rows.offsetTop,
      room: scroller.clientHeight,
    });
    setSpan((before) => {
      const next = spanToDraw(
        before,
        visible,
        rowOverscan,
        latest.current.count,
      );
      return before !== undefined && sameSpan(before, next) ? before : next;
    });
  }, []);

  const measuredAgain = useCallback((changed: [string, number][]) => {
    setSizes((before) => new Map([...before, ...changed]));
  }, []);

  useLayoutEffect(() => {
    onShown(lines);
  }, [onShown, lines]);

  useLayoutEffect(() => {
    latest.current = { offsets, count };
    if (box === null || printing) return;
    const scroller = scrollRef.current as HTMLDivElement;
    const rows = scroller.querySelector("tbody") as HTMLTableSectionElement;
    const pending = correction.current;
    correction.current = undefined;
    if (pending !== undefined) {
      // A table scrolled to its end, as Ctrl+End leaves it, stays there, its last row in view.
      const top = pending.atEnd
        ? furthest(scroller)
        : shiftAbove(
            pending.before,
            offsets,
            pending.scrollTop - rows.offsetTop,
          ) + rows.offsetTop;
      if (Math.abs(top - scroller.scrollTop) >= 1) scroller.scrollTop = top;
    }
    if (span !== undefined) {
      const changed = [...drawnSizes(rows)].flatMap(
        ([index, size]): [string, number][] => {
          const key = keys.at(index) as string;
          return sizes.get(key) === size ? [] : [[key, size]];
        },
      );
      if (changed.length > 0) {
        correction.current = {
          before: offsets,
          scrollTop: scroller.scrollTop,
          // At its end as the rows were placed before they were measured, or as they are now. At its
          // top, it only seems so, while its rows are taken to fit.
          atEnd:
            scroller.scrollTop > 0 &&
            scroller.scrollTop >=
              Math.min(
                furthest(scroller) -
                  rows.offsetHeight +
                  (offsets.at(-1) as number),
                furthest(scroller),
              ) -
                1,
        };
        measuredAgain(changed);
      }
    }
    recompute(scroller);
  });

  useEffect(() => {
    if (box === null) return undefined;
    const frames = new Set<number>();
    // At most once a frame for each.
    const soon = (then: () => void) => {
      let frame = 0;
      return () => {
        cancelAnimationFrame(frame);
        frames.delete(frame);
        frame = requestAnimationFrame(then);
        frames.add(frame);
      };
    };
    const scrolled = soon(() => {
      recompute(box);
    });
    const beforePrint = () => {
      flushSync(() => {
        setPrinting(true);
      });
    };
    const afterPrint = () => {
      setPrinting(false);
    };
    box.addEventListener("scroll", scrolled);
    const watching = new ResizeObserver(
      soon(() => {
        setResized((times) => times + 1);
      }),
    );
    watching.observe(box);
    watching.observe(box.querySelector("tbody") as HTMLTableSectionElement);
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      for (const frame of frames) cancelAnimationFrame(frame);
      box.removeEventListener("scroll", scrolled);
      watching.disconnect();
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, [box, recompute]);

  return body;
}
