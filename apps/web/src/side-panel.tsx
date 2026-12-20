// SPDX-License-Identifier: Apache-2.0

// A page's content with side panels beside it: their width and slide, the stack of panels open at
// once, drawn by side-panel-stack.tsx, and each panel's frame.

import focusClasses from "./focus.module.css";
import { ActionIcon, FocusTrap } from "@mantine/core";
import {
  useLocalStorage,
  useMediaQuery,
  usePrevious,
  useReducedMotion,
} from "@mantine/hooks";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { composingWord } from "./composing.ts";
import { Icon } from "./icons.tsx";
import { PartsShareEdge, shareStyle } from "./height-share-edge.tsx";
import { keptNumber } from "./kept.ts";
import { frameMark } from "./panel-frame.ts";
import { ResizeEdge } from "./resize-edge.tsx";
import classes from "./side-panel.module.css";
import {
  drawn,
  joined,
  namesOf,
  PanelStack,
  type SidePanel,
  StackPlaceContext,
  useMotionEnds,
} from "./side-panel-stack.tsx";

export { joined, motionLasts, type SidePanel } from "./side-panel-stack.tsx";

// The panel's width in pixels: at first, and the least it and the content beside it may have.
export const panelWidths = { start: 640, least: 320, step: 32 } as const;

// The width to give the panel, kept between the least it may have and the most that leaves the
// content its least.
export function panelWidth(wanted: number, room: number): number {
  return Math.round(
    Math.max(panelWidths.least, Math.min(wanted, room - panelWidths.least)),
  );
}

export const useNarrow = () => useMediaQuery("(max-width: 48em)");

// The panels' slide: opening while they slide in, and those just closed, which stay, out of reach and
// as wide as they were, while they slide out. Panels already open as the page is drawn, or opened or
// closed without motion or on a narrow screen, do not slide.
function usePanelSlide(
  panel: ReactNode | false,
  width: number,
  slides: boolean,
) {
  const open = panel !== false;
  const [closing, setClosing] = useState<{ node: ReactNode; width: number }>();
  const [opening, setOpening] = useState(false);
  const previous = usePrevious(panel);
  const previousWidth = usePrevious(width);
  if (open && closing !== undefined) setClosing(undefined);
  if (!slides && (opening || closing !== undefined)) {
    setOpening(false);
    setClosing(undefined);
  }
  if (open && previous === false && slides && !opening) setOpening(true);
  if (!open && previous && slides && closing?.node !== previous) {
    // Panels shown before have had a width.
    setClosing({ node: previous, width: previousWidth as number });
  }
  const slid = () => {
    setOpening(false);
    setClosing(undefined);
  };
  useMotionEnds(opening || closing !== undefined, slid);
  return { shown: open ? panel : closing?.node, opening, closing, slid };
}

// The layout's width as if the page had no scroll bar, given the window's width and the page's
// beside any scroll bar, so the panels keep their width as the page's scroll bar comes and goes.
// While it shows, the content beside the panels may have that much less than its least.
export const roomWithoutScrollBar = (
  layoutWidth: number,
  windowWidth: number,
  pageWidth: number,
) => layoutWidth + Math.max(0, windowWidth - pageWidth);

const roomOf = (layout: HTMLDivElement) =>
  roomWithoutScrollBar(
    layout.getBoundingClientRect().width,
    window.innerWidth,
    document.documentElement.clientWidth,
  );

// The layout's width, so the panels leave the content its least however wide they were left.
function useRoom(layout: RefObject<HTMLDivElement | null>) {
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const element = drawn(layout.current);
    const measure = () => {
      setRoom(roomOf(element));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [layout]);
  return room;
}

export function WithSidePanel({
  bar,
  panels,
  storageKey,
  children,
}: {
  // What runs the page's full width above the content and the panels alike, such as a table's bar,
  // so opening a panel never moves it.
  bar?: ReactNode;
  // The panels open, top to bottom, or none while all are closed.
  panels: readonly SidePanel[];
  // Where the panels' width, and their shares of the height, are kept for next time. The width is
  // the same whichever panels are open.
  storageKey: string;
  children: ReactNode;
}) {
  const narrow = useNarrow();
  const reduceMotion = useReducedMotion();
  const layout = useRef<HTMLDivElement>(null);
  const [kept, setWidth] = useLocalStorage<unknown>({
    key: storageKey,
    defaultValue: panelWidths.start,
  });
  // A width kept that isn't a number starts again at the start, and one below the least is kept to
  // it; panelWidth keeps the most to the room.
  const width = Math.max(
    panelWidths.least,
    keptNumber(kept) ?? panelWidths.start,
  );
  const shownWidth = panelWidth(width, useRoom(layout));
  const open = panels.length > 0;
  const moves = !reduceMotion && !narrow;
  const panel = open && (
    <PanelStack
      panels={panels}
      storageKey={storageKey}
      moves={moves}
      narrow={narrow}
    />
  );
  const { shown, opening, closing, slid } = usePanelSlide(
    panel,
    shownWidth,
    moves,
  );
  // While the panels slide, the content keeps the width it has once they are closed.
  const sliding = opening || closing !== undefined;
  const resize = (wanted: number) => {
    setWidth(panelWidth(wanted, roomOf(drawn(layout.current))));
  };
  const beside = (
    <div
      ref={layout}
      className={joined(classes.layout, sliding && classes.layoutSliding)}
      style={
        {
          "--side-panel-column": `${String(open && !narrow && !sliding ? shownWidth : 0)}px`,
          "--side-panel-shown": `${String(closing?.width ?? shownWidth)}px`,
        } as CSSProperties
      }
    >
      {children}
      {shown && (
        // Kept in place on a narrow screen too, where the panels cover the screen by their own
        // styles, so what they hold stays as it was when the window narrows or widens. Marked, so a
        // page that closes its panel on a click outside it leaves clicks on the edge be.
        <div
          className={joined(
            classes.panelPlace,
            narrow && classes.panelPlaceNarrow,
            sliding && classes.sliding,
            opening && classes.entering,
            closing !== undefined && classes.leaving,
          )}
          data-side-panel
          inert={!open}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) slid();
          }}
        >
          {!narrow && (
            <ResizeEdge
              separator={{
                vertical: true,
                label: `Resize ${namesOf(panels)}`,
                controls: panels.map(({ id }) => id).join(" "),
                // The width drawn, which the room may hold below the width kept.
                value: shownWidth,
                least: panelWidths.least,
                onStep: (step) => {
                  // Moving the edge left widens the panel.
                  resize(shownWidth - step * panelWidths.step);
                },
              }}
              className={classes.resizer}
              onDrag={({ x }) => {
                const right = drawn(layout.current).getBoundingClientRect()
                  .right;
                resize(right - x);
              }}
            />
          )}
          {shown}
        </div>
      )}
    </div>
  );
  return (
    <div className={classes.underBar}>
      {bar}
      {beside}
    </div>
  );
}

// The line under a panel's title, such as its record's key, placed by the panel's own layout.
export function PanelSubtitle({
  className,
  children,
}: {
  className: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={[classes.subtitle, className].join(" ")}>{children}</div>
  );
}

// Whether a dropdown is open from an element, such as a select's choices or a menu: Mantine marks
// it, since its Esc closes the dropdown without stopping a dialog or panel around it hearing it.
const hasOpenDropdown = (target: EventTarget) =>
  target instanceof HTMLElement &&
  target.getAttribute("data-mantine-stop-propagation") === "true";

// Marks what holds rows with pencils, such as a side panel, so the pointer over it shows the pencil
// of the row pointed at alone.
export const pencilsArea = { "data-pencils": "" } as const;

// A side panel's frame: its title, with any controls for the whole record beside it and a line
// under it, a close button unless it closes only by its own buttons, what it holds, scrolling, and
// a foot that stays in view, such as Save. What it holds scrolls in the frame, or in a box of
// `sidePanelScroll` right inside it, for the edge drawn above it once scrolled. Esc closes it too,
// unless something inside has used it already or it closes a dropdown. Under another panel, it
// offers Maximize. Covering the content on a narrow screen, it holds focus until it is closed.
export function SidePanelFrame({
  id,
  titleId,
  title,
  marked,
  actions,
  subtitle,
  narrow,
  close,
  foot,
  footEdge,
  children,
}: {
  id: string;
  titleId: string;
  title: ReactNode;
  // The record's marks drawn around the title, such as a draft's dot and its facts, kept out of
  // the heading so it names the record alone.
  marked?: (heading: ReactNode) => ReactNode;
  actions?: ReactNode;
  subtitle?: ReactNode;
  narrow: boolean;
  // The close button's name, such as "Close metrics", what it does, and whether Esc does it too, as
  // it does unless said otherwise; none for a panel that closes only by its own buttons.
  close?: { label: string; onClose: () => void; byEscape?: boolean };
  foot?: ReactNode;
  // An edge above the foot, sharing the panel's height with what the panel holds: the edge's name,
  // and the share above it in percent, which the panel keeps.
  footEdge?: { label: string; share: number; onShare: (share: number) => void };
  children: ReactNode;
}) {
  const place = useContext(StackPlaceContext);
  const [scrolled, setScrolled] = useState(false);
  // The parts an edge above the foot shares the height of, kept once drawn so the edge is drawn
  // with them.
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const [footBox, setFootBox] = useState<HTMLDivElement | null>(null);
  const shared = foot !== undefined && footEdge !== undefined;
  return (
    <FocusTrap active={narrow}>
      <section
        id={id}
        // A click on its empty space puts focus on it, so Esc is heard there too.
        tabIndex={-1}
        className={joined(
          narrow ? classes.frameNarrow : classes.frame,
          foot !== undefined && classes.frameFooted,
          focusClasses.readFirst,
        )}
        aria-labelledby={titleId}
        {...{ [frameMark]: "" }}
        {...pencilsArea}
        {...(narrow
          ? { role: "dialog", "aria-modal": true, "data-side-panel": "" }
          : {})}
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" ||
            event.defaultPrevented ||
            hasOpenDropdown(event.target) ||
            composingWord(event) ||
            close === undefined ||
            close.byEscape === false
          ) {
            return;
          }
          event.preventDefault();
          close.onClose();
        }}
      >
        <div className={classes.head}>
          {marked === undefined ? (
            <h2
              id={titleId}
              className={joined(classes.title, focusClasses.readFirst)}
              tabIndex={-1}
            >
              {title}
            </h2>
          ) : (
            <div className={classes.markedTitle}>
              {marked(
                <h2
                  id={titleId}
                  className={joined(classes.title, focusClasses.readFirst)}
                  tabIndex={-1}
                >
                  {title}
                </h2>,
              )}
            </div>
          )}
          {actions !== undefined && (
            <div className={classes.actions}>{actions}</div>
          )}
          {place !== undefined && (
            <ActionIcon
              variant="subtle"
              color="gray"
              aria-label={`${place.maximized ? "Restore" : "Maximize"} ${place.name}`}
              // Focus moves to the button, as not every browser gives it on a click, so it never stays
              // in a panel folding away.
              onClick={(event) => {
                event.currentTarget.focus();
                place.onToggle();
              }}
            >
              <Icon name={place.maximized ? "restore" : "maximize"} />
            </ActionIcon>
          )}
          {close !== undefined && (
            <ActionIcon
              variant="subtle"
              color="gray"
              aria-label={close.label}
              onClick={close.onClose}
            >
              <Icon name="close" />
            </ActionIcon>
          )}
        </div>
        {subtitle !== undefined && (
          <PanelSubtitle className={classes.subtitlePlace}>
            {subtitle}
          </PanelSubtitle>
        )}
        <div
          ref={setBody}
          id={shared ? `${id}-body` : undefined}
          className={
            shared ? joined(classes.body, classes.bodyShared) : classes.body
          }
          style={shared ? shareStyle(footEdge.share) : undefined}
          data-scrolled={scrolled || undefined}
          // A scroll does not bubble, so what scrolls inside is heard as it is captured. Only the
          // body and its scrolling box count, not a list in it or a table scrolled sideways.
          onScrollCapture={(event) => {
            const box = event.target;
            if (
              box instanceof HTMLElement &&
              (box === event.currentTarget ||
                (box.parentElement === event.currentTarget &&
                  box.classList.contains(String(classes.scroll))))
            ) {
              setScrolled(box.scrollTop > 0);
            }
          }}
        >
          {children}
        </div>
        {shared && body !== null && footBox !== null && (
          <PartsShareEdge
            upper={body}
            lower={footBox}
            label={footEdge.label}
            controls={`${id}-body ${id}-foot`}
            share={footEdge.share}
            onShare={footEdge.onShare}
            className={joined(classes.stackResizer, classes.footEdge)}
          />
        )}
        {foot !== undefined && (
          <div
            ref={setFootBox}
            id={shared ? `${id}-foot` : undefined}
            className={
              shared ? joined(classes.foot, classes.footShared) : classes.foot
            }
            style={shared ? shareStyle(100 - footEdge.share) : undefined}
          >
            {foot}
          </div>
        )}
      </section>
    </FocusTrap>
  );
}

// Content beside a side panel that scrolls within its place, such as a list of records.
export const sidePanelScroll = classes.scroll;
