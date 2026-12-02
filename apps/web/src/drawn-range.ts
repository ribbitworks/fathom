// SPDX-License-Identifier: Apache-2.0

// Which of a long list of items, laid end to end, to draw: those in view, with some to spare either
// side, and the room the others take, so a table of hundreds of rows draws only the few on screen.

// How many rows are drawn beyond those in view on either side, so scrolling a little shows rows
// already drawn.
export const rowOverscan = 8;

// The height a row is taken to have until it has been drawn and measured.
export const estimatedRowHeight = 36;

// Items from `start` up to but not including `end`.
export interface Span {
  start: number;
  end: number;
}

// What is drawn, in order: an item, or the room of items left out between those drawn.
export type DrawnPiece =
  | { item: number; gap?: never }
  | { gap: { count: number; size: number }; item?: never };

// Where each item starts, and, last, where the items end.
export function offsetsOf(sizes: readonly number[]): number[] {
  const offsets = [0];
  for (const size of sizes) offsets.push((offsets.at(-1) as number) + size);
  return offsets;
}

// The first index whose offset is past `point`, among the offsets after the first.
function firstEndingAfter(offsets: readonly number[], point: number): number {
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((offsets.at(middle + 1) as number) > point) high = middle;
    else low = middle + 1;
  }
  return low;
}

// The items any part of which lies within `room` from `from`.
export function spanInView(
  offsets: readonly number[],
  { from, room }: { from: number; room: number },
): Span {
  const count = offsets.length - 1;
  const start = Math.min(firstEndingAfter(offsets, from), count);
  const end = Math.max(
    start,
    Math.min(firstEndingAfter(offsets, from + room - 1) + 1, count),
  );
  return { start, end };
}

// The items to draw for those in view: those drawn already while the ones in view sit within them
// with at least half the spare to either side, so scrolling a little draws nothing anew; or else
// those in view with all the spare.
export function spanToDraw(
  drawn: Span | undefined,
  visible: Span,
  overscan: number,
  count: number,
): Span {
  const margin = Math.floor(overscan / 2);
  if (
    drawn !== undefined &&
    drawn.end <= count &&
    drawn.start <= Math.max(0, visible.start - margin) &&
    drawn.end >= Math.min(count, visible.end + margin)
  ) {
    return drawn;
  }
  return {
    start: Math.max(0, visible.start - overscan),
    end: Math.min(count, visible.end + overscan),
  };
}

// The items in the span and those kept wherever they are, such as the one with focus, in order,
// with the room of those left out between them.
export function drawnPieces(
  offsets: readonly number[],
  span: Span,
  kept: readonly number[],
): DrawnPiece[] {
  const count = offsets.length - 1;
  const items = [
    ...new Set([
      ...kept.filter((item) => item >= 0 && item < count),
      ...Array.from(
        { length: Math.max(0, Math.min(span.end, count) - span.start) },
        (_, index) => span.start + index,
      ),
    ]),
  ].sort((first, second) => first - second);
  const pieces: DrawnPiece[] = [];
  let next = 0;
  const gapTo = (item: number) => {
    // In whole pixels, so the items after it sit at the same fraction of a pixel however the room
    // is estimated, and are measured the same: a browser gives places rounded to a pixel.
    const size = Math.round(
      (offsets.at(item) as number) - (offsets.at(next) as number),
    );
    if (item > next && size > 0) {
      pieces.push({ gap: { count: item - next, size } });
    }
  };
  for (const item of items) {
    gapTo(item);
    pieces.push({ item });
    next = item + 1;
  }
  gapTo(count);
  return pieces;
}

// Where to scroll to keep the item at `scrollTop` where it is on screen once the items' sizes
// change: by as much as those before it grew or shrank.
export function shiftAbove(
  offsetsBefore: readonly number[],
  offsetsAfter: readonly number[],
  scrollTop: number,
): number {
  const count = Math.min(offsetsBefore.length, offsetsAfter.length) - 1;
  if (count <= 0) return scrollTop;
  const item = Math.min(firstEndingAfter(offsetsBefore, scrollTop), count - 1);
  return (
    scrollTop +
    (offsetsAfter.at(item) as number) -
    (offsetsBefore.at(item) as number)
  );
}
