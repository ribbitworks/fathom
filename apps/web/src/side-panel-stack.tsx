// SPDX-License-Identifier: Apache-2.0

// The panels stacked in the side column: their shares of its height, kept for next time, the edges
// between them, the panel maximized and the one in front, and their motion as they come and go;
// with the parts the column and each panel's frame share.

import { allOf, sameItems } from "@fathom/shared";
import { useLocalStorage, usePrevious } from "@mantine/hooks";
import {
  createContext,
  type CSSProperties,
  Fragment,
  memo,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { HeightShareEdge, stackShares } from "./height-share-edge.tsx";
import { keptNumber } from "./kept.ts";
import classes from "./side-panel.module.css";

// An element a ref holds once the panels are drawn, as by the time the user moves an edge; one
// missing then is a fault, said at once.
export function drawn(element: HTMLDivElement | null | undefined) {
  if (element === null || element === undefined)
    throw new Error("The side panel is not drawn.");
  return element;
}

// A panel beside the content. Several open at once are stacked, the first at the top, each taking a
// share of the height that the edges between them move, kept for next time by the kind of panel, or
// as tall as what it holds, with no edge beside it to move.
export interface SidePanel {
  // The kind of panel, such as "metrics", by which its share of the height is kept.
  key: string;
  // The panel's id, which the edges that resize it control.
  id: string;
  // The panel's name in the names of those edges, such as "metrics".
  name: string;
  node: ReactNode;
  // As tall as what it holds, beside another panel, leaving the rest to the panels beside it.
  fits?: boolean;
}

// Class names joined, leaving out those not given.
export const joined = (...names: (string | false | undefined)[]) =>
  names.filter((name) => typeof name === "string").join(" ");

// The panels' names in words, such as "Background and metrics", for the edges that resize them.
export const namesOf = (panels: readonly SidePanel[]) =>
  allOf(panels.map(({ name }) => name));

// A panel under another may be maximized, on a screen wide enough to stack them.
export const maximizable = (
  keys: readonly string[],
  key: string,
  narrow: boolean,
): boolean => !narrow && keys.indexOf(key) > 0;

// Opening or closing any panel restores the stack, so a panel opened shows.
export const maximizedPanel = (
  keys: readonly string[],
  openBefore: readonly string[],
  asked: string | undefined,
  narrow: boolean,
): string | undefined =>
  asked !== undefined &&
  maximizable(keys, asked, narrow) &&
  sameItems(keys, openBefore)
    ? asked
    : undefined;

interface StackPlace {
  name: string;
  maximized: boolean;
  onToggle: () => void;
}

export const StackPlaceContext = createContext<StackPlace | undefined>(
  undefined,
);

// How long a panel's motion may take before it is taken as ended, for a browser that never says it
// has, such as one that skips it.
export const motionLasts = 400;

// Ends a motion once it has had its time, if the browser has not said it ended, the time starting
// again whenever the motion's aim changes.
export function useMotionEnds(
  moving: boolean,
  ended: () => void,
  aim?: unknown,
) {
  const end = useRef(ended);
  useLayoutEffect(() => {
    end.current = ended;
  });
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => {
      end.current();
    }, motionLasts);
    return () => {
      clearTimeout(timer);
    };
  }, [moving, aim]);
}

// The panels a stack shows: those open, and those just closed while others stay, which stay where
// they were, out of reach, while they shrink away. Those opened beside others are arriving while they
// grow into their place. Without motion, a panel comes and goes at once, as one as tall as what it
// holds always does, since its height can't be moved to.
function useStackChanges(
  panels: readonly SidePanel[],
  moves: boolean,
  // Those that come and go at once: a panel that may be as tall as what it holds, since its height
  // can't be slid to, even where it fills the column instead.
  movesAtOnce: (panel: SidePanel) => boolean,
) {
  const [leaving, setLeaving] = useState<
    readonly { panel: SidePanel; at: number }[]
  >([]);
  const [arriving, setArriving] = useState<readonly string[]>([]);
  const before = usePrevious(panels);
  const keys = panels.map(({ key }) => key);
  if (!moves && (leaving.length > 0 || arriving.length > 0)) {
    setLeaving([]);
    setArriving([]);
  }
  if (before !== undefined && moves) {
    const gone = before.filter(
      (panel) =>
        !keys.includes(panel.key) &&
        !movesAtOnce(panel) &&
        !leaving.some((gone) => gone.panel.key === panel.key),
    );
    if (gone.length > 0) {
      setLeaving([
        ...leaving,
        ...gone.map((panel) => ({ panel, at: before.indexOf(panel) })),
      ]);
    }
    const added = panels
      .filter(
        (panel) =>
          !before.some(({ key }) => key === panel.key) &&
          !movesAtOnce(panel) &&
          !arriving.includes(panel.key),
      )
      .map(({ key }) => key);
    if (added.length > 0) setArriving([...arriving, ...added]);
  }
  // A panel opened again while it shrinks away stays.
  if (leaving.some(({ panel }) => keys.includes(panel.key))) {
    setLeaving(leaving.filter(({ panel }) => !keys.includes(panel.key)));
  }
  useMotionEnds(leaving.length > 0 || arriving.length > 0, () => {
    setLeaving([]);
    setArriving([]);
  });
  const shown = [...panels];
  for (const { panel, at } of leaving) {
    shown.splice(Math.min(at, shown.length), 0, panel);
  }
  return {
    shown,
    isLeaving: (panel: SidePanel) => !keys.includes(panel.key),
    isArriving: (panel: SidePanel) => arriving.includes(panel.key),
    settled: (key: string) => {
      setLeaving((current) => current.filter(({ panel }) => panel.key !== key));
      setArriving((current) => current.filter((arrived) => arrived !== key));
    },
  };
}

// The stacked panels' weights read back from the browser, leaving out any that isn't above 0, so
// each such panel starts again at its default.
export function keptHeights(kept: unknown): Record<string, number> {
  if (typeof kept !== "object" || kept === null) return {};
  return Object.fromEntries(
    Object.entries(kept).flatMap(([key, weight]) => {
      const number = keptNumber(weight);
      return number !== undefined && number > 0 ? [[key, number]] : [];
    }),
  );
}

// Each stacked panel's share of the height, kept for next time by the kind of panel, and moving the
// edge between two to share it differently.
function useStackHeights(storageKey: string) {
  const [kept, setHeights] = useLocalStorage<unknown>({
    key: `${storageKey}-heights`,
    defaultValue: {},
  });
  const heights = keptHeights(kept);
  const height = (panel: SidePanel) => heights[panel.key] ?? 1;
  // The share of the height of the panel above an edge, of it and the one below, in percent.
  const shareOf = (above: SidePanel, below: SidePanel) =>
    Math.round((100 * height(above)) / (height(above) + height(below)));
  const share = (above: SidePanel, below: SidePanel, kept: number) => {
    const both = height(above) + height(below);
    setHeights((current: unknown) => ({
      ...keptHeights(current),
      [above.key]: (both * kept) / 100,
      [below.key]: (both * (100 - kept)) / 100,
    }));
  };
  return { height, shareOf, share };
}

// The keys of a stack's panels open now and as it was last drawn.
interface StackKeys {
  keys: readonly string[];
  before: readonly string[];
}

// Whether a panel asks to be as tall as what it holds.
const fits = (panel: SidePanel) => panel.fits === true;

// The panel a narrow screen shows of a stack, where only one fits: the one opened last, or, once it
// closes, the one in front before it. Of panels opened together, the top one is in front.
function useFrontPanel({ keys, before }: StackKeys): string | undefined {
  const [order, setOrder] = useState<readonly string[]>(() =>
    [...keys].reverse(),
  );
  const opened = keys.filter((key) => !before.includes(key)).reverse();
  const now = [
    ...keys.filter((key) => !order.includes(key) && !opened.includes(key)),
    ...order.filter((key) => keys.includes(key) && !opened.includes(key)),
    ...opened,
  ];
  if (now.join("\n") !== order.join("\n")) setOrder(now);
  return now.at(-1);
}

// The panel maximized in a stack, and its place for each panel under another; the stack folds the
// panels above it away, or unfolds them, with motion where the stack moves.
function useMaximized(
  { keys, before }: StackKeys,
  narrow: boolean,
  moves: boolean,
) {
  const [asked, setAsked] = useState<string>();
  const maximized = maximizedPanel(keys, before, asked, narrow);
  if (asked !== undefined && maximized === undefined) setAsked(undefined);
  const [folding, setFolding] = useState<{ to: string | undefined }>();
  const wasMaximized = usePrevious(maximized);
  if (
    moves &&
    wasMaximized !== maximized &&
    (folding === undefined || folding.to !== maximized)
  ) {
    setFolding({ to: maximized });
  }
  useMotionEnds(
    folding !== undefined,
    () => {
      setFolding(undefined);
    },
    folding,
  );
  const placeOf = (panel: SidePanel): StackPlace | undefined =>
    maximizable(keys, panel.key, narrow)
      ? {
          name: panel.name,
          maximized: maximized === panel.key,
          onToggle: () => {
            setAsked(maximized === panel.key ? undefined : panel.key);
          },
        }
      : undefined;
  return { maximized, folding: folding !== undefined, placeOf };
}

// Not drawn again while only the panels' width changes, as while their edge is dragged.
export const PanelStack = memo(function PanelStack({
  panels,
  storageKey,
  moves,
  narrow,
}: {
  panels: readonly SidePanel[];
  storageKey: string;
  moves: boolean;
  narrow: boolean;
}) {
  const { height, shareOf, share } = useStackHeights(storageKey);
  const { shown, isLeaving, isArriving, settled } = useStackChanges(
    panels,
    moves,
    fits,
  );
  const keys = panels.map(({ key }) => key);
  const stackKeys = { keys, before: usePrevious(keys) ?? keys };
  const { maximized, folding, placeOf } = useMaximized(
    stackKeys,
    narrow,
    moves,
  );
  const front = useFrontPanel(stackKeys);
  const items = useRef(new Map<string, HTMLDivElement>());
  // Shares are kept as weights, scaled so the smallest open is 1: a flex item whose weights add up
  // to less than 1 takes only that part of the room, so a panel left alone after its neighbour
  // closed would stop short of the bottom.
  const smallest = Math.min(...shown.map(height));
  // Where each panel is drawn, by the time an edge beside it is moved.
  const box = (panel: SidePanel) =>
    drawn(items.current.get(panel.key)).getBoundingClientRect();
  // A panel is as tall as what it holds only beside another, with none maximized; alone or
  // maximized, it fills the column as any panel does.
  // A narrow screen shows one panel, covering it.
  const fitted = (panel: SidePanel) =>
    fits(panel) && !narrow && keys.length > 1 && maximized === undefined;
  return (
    <div
      className={joined(
        classes.stack,
        folding && classes.stackFolding,
        panels.some(fitted) && classes.stackFitting,
      )}
      style={
        {
          "--stack-least": `${String(stackShares.least)}%`,
        } as CSSProperties
      }
    >
      {shown.map((panel, at) => {
        const above = shown[at - 1];
        const gone = isLeaving(panel);
        const hidden = maximized !== undefined && maximized !== panel.key;
        return (
          <Fragment key={panel.key}>
            {above !== undefined && (
              <div
                className={joined(
                  classes.stackEdge,
                  (gone ||
                    isLeaving(above) ||
                    isArriving(above) ||
                    isArriving(panel)) &&
                    classes.stackEdgeMoving,
                  (gone || isLeaving(above)) && classes.stackEdgeLeaving,
                  maximized !== undefined && classes.stackEdgeFolded,
                )}
                inert={gone || isLeaving(above) || maximized !== undefined}
              >
                {/* Beside a panel as tall as what it holds, the gap stays, with no height to move. */}
                {!fitted(above) && !fitted(panel) && (
                  <HeightShareEdge
                    label={`Resize heights of ${namesOf([above, panel])}`}
                    controls={`${above.id} ${panel.id}`}
                    share={shareOf(above, panel)}
                    onShare={(kept) => {
                      share(above, panel, kept);
                    }}
                    span={() => ({
                      top: box(above).top,
                      bottom: box(panel).bottom,
                    })}
                    className={classes.stackResizer}
                  />
                )}
              </div>
            )}
            <div
              ref={(element) => {
                if (element === null) items.current.delete(panel.key);
                else items.current.set(panel.key, element);
              }}
              className={joined(
                classes.stackItem,
                isArriving(panel) && classes.stackItemArriving,
                gone && classes.stackItemLeaving,
                hidden && classes.stackItemFolded,
                panel.key !== front && classes.stackItemBehind,
                fitted(panel) && classes.stackItemFitted,
                fitted(panel) &&
                  keys.indexOf(panel.key) === 0 &&
                  classes.stackItemFittedTop,
              )}
              style={
                { "--stack-share": height(panel) / smallest } as CSSProperties
              }
              inert={gone || hidden}
              onTransitionEnd={(event) => {
                if (event.target === event.currentTarget) settled(panel.key);
              }}
              onTransitionCancel={(event) => {
                if (event.target === event.currentTarget) settled(panel.key);
              }}
            >
              <StackPlaceContext value={placeOf(panel)}>
                {panel.node}
              </StackPlaceContext>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
});
