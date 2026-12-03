// SPDX-License-Identifier: Apache-2.0

// A table's timeline of dates, on the shared timeline: a row for each record put on it, with a Live
// lane where a draft moves its dates.

import {
  daysBetween,
  type PaletteColour,
  type RecordKeyOf,
} from "@fathom/shared";
import { Menu, VisuallyHidden } from "@mantine/core";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { CardMenu } from "./card-menu.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import {
  datesSpan,
  diamondReach,
  laneLayout,
  lanesInOrder,
  liveReach,
  markMove,
  rangeOf,
  type RowDate,
} from "./date-timeline.ts";
import classes from "./dates-timeline.module.css";
import { formatDay } from "./day-formats.ts";
import type { DraftLike } from "./draft-marks.ts";
import pageClasses from "./pages.module.css";
import { CopyLinkItem } from "./record-key.tsx";
import { releaseColourStyle } from "./releases.ts";
import { joined } from "./side-panel.tsx";
import { MarkedItem } from "./status-mark.tsx";
import { type TabStop, tabStop, useIsTabStop } from "./tab-stop.ts";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { TimelineDiamond } from "./timeline-diamond.tsx";
import { TimelineRowName } from "./timeline-row-name.tsx";
import type { Px, TimelineRow } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

// A diamond's identifier on the timeline: its row's, its lane's and its date's.
const markIdOf = (row: string, live: boolean, key: string) =>
  `${row} ${live ? "live" : "shown"} ${key}`;

// Moves focus from a diamond to the one an arrow key, Home or End asks for, among the timeline's
// lanes as drawn. Its diamonds are one Tab stop.
function moveAmongMarks(event: KeyboardEvent<HTMLElement>) {
  // With Alt, Ctrl or Cmd held, a key is the browser's, such as Alt+Left for Back.
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const from = event.currentTarget;
  // One timeline shows at a time, so its lanes are the page's.
  const lanes = [
    ...from.ownerDocument.querySelectorAll("[data-dates-lane]"),
  ].map((lane) => [
    ...lane.querySelectorAll<HTMLElement>(":scope > [data-mark]"),
  ]);
  const to = markMove(
    lanes,
    from,
    event.key,
    (mark) => mark.getBoundingClientRect().left,
  );
  if (to === undefined) return;
  event.preventDefault();
  to.focus();
}

// A date's diamond, named in its tip, the one Tab reaches among the timeline's or reached by the
// arrow keys, which move among them.
function DatesDiamond({
  id,
  words,
  at,
  stop,
}: {
  id: string;
  words: string;
  at: number;
  stop: TabStop;
}) {
  const reached = useIsTabStop(stop, id);
  return (
    <TimelineDiamond
      as="li"
      left={pixels(at)}
      className={classes.diamond}
      focusable
      tabIndex={reached ? 0 : -1}
      data-mark={id}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
      onFocus={() => {
        stop.set(id);
      }}
      onKeyDown={moveAmongMarks}
      {...{ [tipAttribute]: words }}
    >
      <VisuallyHidden>{words}</VisuallyHidden>
    </TimelineDiamond>
  );
}

// A record on the timeline, as its page gives it.
export interface DatesRow {
  id: string;
  name: string;
  colour: PaletteColour;
  // Its dates as the view shows them, each named by its column, and, where a draft moves them,
  // as they are live.
  dates: readonly RowDate[];
  live?: readonly RowDate[] | undefined;
  draft?: DraftLike | undefined;
  heldBy?: string | undefined;
  // Its key, for Copy link, once saved.
  link?: RecordKeyOf | undefined;
}

// A date's diamond sits in the middle of its day.
const dayMiddle = 0.5;

// The room under a lane's diamonds, and above its names.
const lanePadding = 8;

const pixels = (at: number) => `${String(at)}px`;

// A lane of a row's dates: its span, a diamond for each date with its column and day in its tip,
// and each date's name over it where laneLayout finds room, all inside the track, its lines of names
// as tall as the text.
function DatesLane({
  name,
  dates,
  from,
  px,
  width,
  live = false,
  markId,
  stop,
}: {
  name: string;
  dates: readonly RowDate[];
  from: string;
  px: Px;
  // The track's width, which the names and diamonds stay inside.
  width: number;
  live?: boolean;
  // Each diamond's identifier on the timeline, the one Tab reaches, and hearing which has focus.
  markId: (key: string) => string;
  stop: TabStop;
}) {
  const { marks } = datesSpan(dates);
  const layout = laneLayout(
    marks,
    (day) => px.of(daysBetween(from, day) + dayMiddle),
    width,
    live ? liveReach : diamondReach,
  );
  // The diamonds are in order of their days, so the first and last end the span.
  const first = layout.diamonds.at(0);
  const last = layout.diamonds.at(-1);
  return (
    <TableTips>
      <ul
        className={joined(
          pageClasses.timelineLane,
          classes.lane,
          live && classes.live,
        )}
        style={
          {
            "--dates-foot": `calc(${String(layout.lines)} * var(--timeline-text-line) + ${pixels(lanePadding)})`,
            ...(layout.dated
              ? { height: `calc(var(--dates-foot) + ${pixels(lanePadding)})` }
              : {}),
          } as CSSProperties
        }
        aria-label={live ? `${name} as it is live` : name}
        data-dates-lane
      >
        {first !== undefined && last !== undefined && first.at < last.at && (
          <li
            className={classes.span}
            style={{
              left: pixels(first.at),
              width: pixels(last.at - first.at),
            }}
            aria-hidden
          />
        )}
        {first !== undefined && live && (
          <li className={classes.liveMark} style={{ left: pixels(first.at) }}>
            <MarkedItem tone="live" />
          </li>
        )}
        {layout.diamonds.map((mark) => (
          <DatesDiamond
            key={mark.key}
            id={markId(mark.key)}
            words={`${mark.name}, ${formatDay(mark.day)}`}
            at={mark.at}
            stop={stop}
          />
        ))}
        {layout.names.map((named) => (
          <li
            key={named.key}
            className={joined(classes.name, named.lifted && classes.lifted)}
            style={
              {
                left: pixels(named.left),
                top: `calc(${String(named.line)} * var(--timeline-text-line))`,
                "--dates-leader": pixels(named.leader),
              } as CSSProperties
            }
            aria-hidden
          >
            {named.name}
          </li>
        ))}
      </ul>
    </TableTips>
  );
}

// A row's label: its coloured name, with its draft's marks, which shows its details, then its menu.
function DatesLabel({
  row,
  onShowDetails,
  onRemove,
}: {
  row: DatesRow;
  onShowDetails: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <CardMenu
      name={row.name}
      inline
      items={
        <>
          <Menu.Item
            onClick={() => {
              onShowDetails(row.id);
            }}
          >
            Show details
          </Menu.Item>
          <CopyLinkItem record={row.link} />
          <Menu.Divider />
          <Menu.Item
            onClick={() => {
              onRemove(row.id);
            }}
          >
            Remove from timeline
          </Menu.Item>
        </>
      }
    >
      {({ onContextMenu, onMenuKey }) => (
        <TimelineRowName
          name={row.name}
          draft={row.draft}
          heldBy={row.heldBy}
          onOpen={() => {
            onShowDetails(row.id);
          }}
          onContextMenu={onContextMenu}
          onKeyDown={(event) => {
            onMenuKey(event);
          }}
        >
          <ColouredName colour={row.colour}>{row.name}</ColouredName>
        </TimelineRowName>
      )}
    </CardMenu>
  );
}

export function DatesTimeline({
  title,
  zoomKey,
  today,
  rows,
  empty,
  onShowDetails,
  onRemove,
}: {
  title: string;
  zoomKey: string;
  today: string;
  // The records on the timeline the view shows, in the order added.
  rows: readonly DatesRow[];
  // What it shows while no rows are on it, such as a way to add them all.
  empty: ReactNode;
  onShowDetails: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  // The diamond Tab reaches: the one last focused, or else the first.
  const [stop] = useState(tabStop);
  const drawn = useMemo(() => {
    const spanned = rows.map((row) => ({
      row,
      span: datesSpan([...row.dates, ...(row.live ?? [])]),
    }));
    const ordered = lanesInOrder(spanned, ({ span }) => span);
    return {
      range: rangeOf(spanned.map(({ span }) => span)),
      ordered,
      // Every diamond, in the order the lanes are drawn.
      marks: ordered.flatMap(({ row }) => [
        ...datesSpan(row.dates).marks.map(({ key }) =>
          markIdOf(row.id, false, key),
        ),
        ...datesSpan(row.live ?? []).marks.map(({ key }) =>
          markIdOf(row.id, true, key),
        ),
      ]),
    };
  }, [rows]);
  // A diamond whose row has left gives Tab back to the first.
  useLayoutEffect(() => {
    const last = stop.get();
    if (last === undefined || !drawn.marks.includes(last)) {
      stop.set(drawn.marks.at(0));
    }
  }, [drawn, stop]);
  const { range } = drawn;
  const timelineRows = useMemo(
    () =>
      drawn.ordered.map(({ row }): TimelineRow => ({
        id: row.id,
        name: row.name,
        label: (
          <DatesLabel
            row={row}
            onShowDetails={onShowDetails}
            onRemove={onRemove}
          />
        ),
        lanes: (px, from, days) => (
          <div style={releaseColourStyle(row.colour)}>
            <DatesLane
              name={row.name}
              dates={row.dates}
              from={from}
              px={px}
              width={px.of(days)}
              markId={(key) => markIdOf(row.id, false, key)}
              stop={stop}
            />
            {row.live !== undefined && (
              <DatesLane
                name={row.name}
                dates={row.live}
                from={from}
                px={px}
                width={px.of(days)}
                live
                markId={(key) => markIdOf(row.id, true, key)}
                stop={stop}
              />
            )}
          </div>
        ),
      })),
    [drawn, stop, onShowDetails, onRemove],
  );
  return (
    <TimelineView
      title={title}
      zoomKey={zoomKey}
      today={today}
      layerForm="releases"
      defaultZoom="all"
      rows={{ name: `${title} rows`, range, rows: timelineRows }}
      // Rows with no dates are framed by today's month alone, so their empty lanes still show.
      spanWhileEmpty={
        rows.length === 0 ? undefined : { first: today, last: today }
      }
      empty={empty}
    />
  );
}
