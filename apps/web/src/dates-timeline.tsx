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
  laneLayout,
  lanesInOrder,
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
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { TimelineDiamond } from "./timeline-diamond.tsx";
import { TimelineRowName } from "./timeline-row-name.tsx";
import type { Px, TimelineRow } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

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

// A lane of a row's dates: its span, a diamond for each date with its column and day in its tip,
// and each date's name over it where laneLayout finds room.
function DatesLane({
  name,
  dates,
  from,
  px,
  live = false,
}: {
  name: string;
  dates: readonly RowDate[];
  from: string;
  px: Px;
  live?: boolean;
}) {
  const { range, marks } = datesSpan(dates);
  const at = (day: string) => daysBetween(from, day) + dayMiddle;
  const layout = laneLayout(marks, (day) => px.of(at(day)));
  const first = marks.at(0);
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
            "--dates-foot": `${String(layout.foot)}px`,
            ...(layout.height === undefined
              ? {}
              : { height: `${String(layout.height)}px` }),
          } as CSSProperties
        }
        aria-label={live ? `${name} as it is live` : name}
      >
        {range !== undefined && range.first !== range.last && (
          <li
            className={classes.span}
            style={{
              left: px(at(range.first)),
              width: px(daysBetween(range.first, range.last)),
            }}
            aria-hidden
          />
        )}
        {live && first !== undefined && (
          <li className={classes.liveMark} style={{ left: px(at(first.day)) }}>
            <MarkedItem tone="live" />
          </li>
        )}
        {marks.map((mark) => {
          const words = `${mark.name}, ${formatDay(mark.day)}`;
          return (
            <TimelineDiamond
              key={mark.key}
              as="li"
              left={px(at(mark.day))}
              className={classes.diamond}
              focusable
              {...{ [tipAttribute]: words }}
            >
              <VisuallyHidden>{words}</VisuallyHidden>
            </TimelineDiamond>
          );
        })}
        {layout.names.map((named) => (
          <li
            key={named.key}
            className={joined(classes.name, named.lifted && classes.lifted)}
            style={{ left: named.left, top: named.top }}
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
  const { range, timelineRows } = useMemo(() => {
    const spanned = rows.map((row) => ({
      row,
      span: datesSpan([...row.dates, ...(row.live ?? [])]),
    }));
    return {
      range: rangeOf(spanned.map(({ span }) => span)),
      timelineRows: lanesInOrder(spanned, ({ span }) => span).map(
        ({ row }): TimelineRow => ({
          id: row.id,
          label: (
            <DatesLabel
              row={row}
              onShowDetails={onShowDetails}
              onRemove={onRemove}
            />
          ),
          lanes: (px, from) => (
            <div style={releaseColourStyle(row.colour)}>
              <DatesLane
                name={row.name}
                dates={row.dates}
                from={from}
                px={px}
              />
              {row.live !== undefined && (
                <DatesLane
                  name={row.name}
                  dates={row.live}
                  from={from}
                  px={px}
                  live
                />
              )}
            </div>
          ),
        }),
      ),
    };
  }, [rows, onShowDetails, onRemove]);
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
