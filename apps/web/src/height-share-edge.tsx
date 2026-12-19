// SPDX-License-Identifier: Apache-2.0

// An edge between two parts, one above the other, that shares their height: between stacked side
// panels, and between what a panel holds and its foot.

import { useLocalStorage } from "@mantine/hooks";
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ResizeEdge } from "./resize-edge.tsx";

// The least share of the height either part may have, in percent, and how far the arrow keys move
// the edge.
export const stackShares = { least: 20, step: 5 } as const;

// The most share of a height, in percent, the upper of two parts may have.
const mostShare = 100 - stackShares.least;

// A part's share of the height it shares, for its style.
export const shareStyle = (share: number) =>
  ({ "--share": String(share) }) as CSSProperties;

// The least share the upper part may have, which is less than the usual least only when the lower
// part leaves it less.
const leastShare = (most: number) => Math.min(stackShares.least, most);

// A share of a height, in percent, kept between the least the upper part may have and the most.
const keptShare = (wanted: number, most: number) =>
  Math.max(leastShare(most), Math.min(most, wanted));

// An edge between two parts, one above the other, dragged or moved by the arrow keys to share their
// height, leaving each its least.
export function HeightShareEdge({
  label,
  controls,
  share,
  most = mostShare,
  onShare,
  span,
  className,
}: {
  label: string;
  controls: string;
  // The upper part's share of the height, in percent, and the most it may have, when the lower part
  // can't be drawn with less than the usual least.
  share: number;
  most?: number | undefined;
  onShare: (share: number) => void;
  // Where the height shared starts and ends on the page.
  span: () => { top: number; bottom: number };
  className: string | undefined;
}) {
  const shown = keptShare(share, most);
  // Only a move the screen shows is kept, so pressing on against where the edge stops leaves the
  // share kept as it was, for when the panel has more room.
  const moveTo = (wanted: number) => {
    const kept = keptShare(wanted, most);
    if (kept !== shown) onShare(kept);
  };
  return (
    <ResizeEdge
      separator={{
        vertical: false,
        label,
        controls,
        value: Math.round(shown),
        least: Math.round(leastShare(most)),
        most: Math.round(most),
        onStep: (step) => {
          moveTo(shown + step * stackShares.step);
        },
      }}
      className={className}
      onDrag={({ y }) => {
        const { top, bottom } = span();
        moveTo((100 * (y - top)) / (bottom - top));
      }}
    />
  );
}

// A number read back from the browser, or nothing where what was kept isn't one, as after a change
// by hand.
export const keptNumber = (kept: unknown): number | undefined =>
  typeof kept === "number" && Number.isFinite(kept) ? kept : undefined;

// A share of a height above an edge, in percent, kept in the browser for next time. One kept that
// isn't a number starts again at the start, and one out of range is kept to the range.
export function useKeptShare(key: string, start: number) {
  const [kept, setKept] = useLocalStorage<unknown>({
    key,
    defaultValue: start,
    // Read before the edge is first drawn, so it opens where it was left.
    getInitialValueInEffect: false,
  });
  const number = keptNumber(kept);
  const share = number === undefined ? start : keptShare(number, mostShare);
  return {
    share,
    keep: (wanted: number) => {
      setKept(wanted);
    },
  };
}

const pixels = (length: string) => Number.parseFloat(length) || 0;

// The height of a part's padding and borders, above and below, which no share of the height
// changes.
function framing(part: HTMLElement) {
  const style = getComputedStyle(part);
  return [
    style.paddingTop,
    style.paddingBottom,
    style.borderTopWidth,
    style.borderBottomWidth,
  ].reduce((sum, length) => sum + pixels(length), 0);
}

// The room two parts, one above the other, share by their shares: where it starts and ends on the
// page, laid out so the upper part's end falls where its share of it does, and that share as
// drawn, in percent.
function sharedRoom(upper: HTMLElement, lower: HTMLElement) {
  const upperBox = upper.getBoundingClientRect();
  const upperFraming = framing(upper);
  const upperRoom = upperBox.height - upperFraming;
  const room =
    upperRoom + lower.getBoundingClientRect().height - framing(lower);
  const top = upperBox.top + upperFraming;
  return { top, bottom: top + room, drawn: (100 * upperRoom) / room };
}

// The most share the upper part may have, when the lower one can't be drawn with its share, as a
// panel's foot in a short panel, which takes the room what it holds needs; nothing while it can.
function mostDrawn(upper: HTMLElement, lower: HTMLElement, share: number) {
  const { drawn } = sharedRoom(upper, lower);
  // Within half a percent is the share as drawn, rounded to pixels.
  return drawn < share - 0.5 ? drawn : undefined;
}

// An edge between two parts already drawn, one above the other, which stops where the lower one
// can't be drawn shorter.
export function PartsShareEdge({
  upper,
  lower,
  share,
  ...edge
}: {
  upper: HTMLElement;
  lower: HTMLElement;
  label: string;
  controls: string;
  share: number;
  onShare: (share: number) => void;
  className: string | undefined;
}) {
  const [most, setMost] = useState<number>();
  const wanted = useRef(share);
  useLayoutEffect(() => {
    wanted.current = share;
  });
  // Measured as the browser first draws the parts and as their size changes, as it does whenever
  // the share does, unless the lower part already takes all the room it needs.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      setMost(mostDrawn(upper, lower, wanted.current));
    });
    observer.observe(upper);
    return () => {
      observer.disconnect();
    };
  }, [upper, lower]);
  return (
    <HeightShareEdge
      {...edge}
      share={share}
      most={most}
      span={() => sharedRoom(upper, lower)}
    />
  );
}
