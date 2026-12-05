// SPDX-License-Identifier: Apache-2.0

// A table's timeline of dates, on the shared timeline: a row for each record put on it, with a Live
// lane where a draft moves its dates.

import {
  daysBetween,
  type PaletteColour,
  type RecordKeyOf,
} from "@fathom/shared";
import { Menu, VisuallyHidden } from "@mantine/core";
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { CardMenu } from "./card-menu.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import {
  datesSpan,
  diamondReach,
  laneLayout,
  lanesInOrder,
  liveReach,
  rangeOf,
  type RowDate,
} from "./date-timeline.ts";
import classes from "./dates-timeline.module.css";
import { formatDay, formatMonth } from "./day-formats.ts";
import type { DraftLike } from "./draft-marks.ts";
import { timelineClasses } from "./page-styles.ts";
import { CopyLinkItem } from "./record-key.tsx";
import { releaseColourStyle } from "./releases.ts";
import { joined } from "./side-panel.tsx";
import { MarkedItem } from "./status-mark.tsx";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { TimelineDiamond } from "./timeline-diamond.tsx";
import { TimelineRowName } from "./timeline-row-name.tsx";
import { useTimelineMark } from "./timeline-marks.ts";
import type { Px, TimelineRow } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

// A date's diamond, one of the timeline's marks, named in its tip.
function DatesDiamond({ words, at }: { words: string; at: number }) {
  return (
    <TimelineDiamond
      as="li"
      left={pixels(at)}
      className={classes.diamond}
      {...useTimelineMark()}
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
}: {
  name: string;
  dates: readonly RowDate[];
  from: string;
  px: Px;
  // The track's width, which the names and diamonds stay inside.
  width: number;
  live?: boolean;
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
          timelineClasses.timelineLane,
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
            words={`${mark.name}, ${mark.month === undefined ? formatDay(mark.day) : formatMonth(mark.month)}`}
            at={mark.at}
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

// A row's label: its coloured name, with its draft's marks, which shows its details, or opens its
// menu for a kind with no details, then its menu.
function DatesLabel({
  row,
  onShowDetails,
  onRemove,
}: {
  row: DatesRow;
  onShowDetails: ((id: string) => void) | undefined;
  onRemove: (id: string) => void;
}) {
  const showDetails =
    onShowDetails === undefined
      ? undefined
      : () => {
          onShowDetails(row.id);
        };
  return (
    <CardMenu
      name={row.name}
      inline
      items={
        <>
          {showDetails !== undefined && (
            <Menu.Item onClick={showDetails}>Show details</Menu.Item>
          )}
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
      {({ onContextMenu, onMenuKey, onOpenMenu }) => (
        <TimelineRowName
          record={row.id}
          name={row.name}
          draft={row.draft}
          onOpen={showDetails ?? onOpenMenu}
          opensMenu={showDetails === undefined}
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
  // Left out for a kind of record with no details, such as a milestone.
  onShowDetails: ((id: string) => void) | undefined;
  onRemove: (id: string) => void;
}) {
  const drawn = useMemo(() => {
    const spanned = rows.map((row) => ({
      row,
      span: datesSpan([...row.dates, ...(row.live ?? [])]),
    }));
    return {
      range: rangeOf(spanned.map(({ span }) => span)),
      ordered: lanesInOrder(spanned, ({ span }) => span),
    };
  }, [rows]);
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
            />
            {row.live !== undefined && (
              <DatesLane
                name={row.name}
                dates={row.live}
                from={from}
                px={px}
                width={px.of(days)}
                live
              />
            )}
          </div>
        ),
      })),
    [drawn, onShowDetails, onRemove],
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
