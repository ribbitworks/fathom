// SPDX-License-Identifier: Apache-2.0

// A table's timeline, on the shared timeline: a row for each record put on it, with a Live lane where a
// draft moves its marks.

import {
  daysBetween,
  type PaletteColour,
  type RecordKeyOf,
} from "@fathom/shared";
import { Menu, VisuallyHidden } from "@mantine/core";
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { ColouredName } from "./colour-swatch.tsx";
import {
  diamondReach,
  laneLayout,
  lanesInOrder,
  liveReach,
  markLanes,
  marksRange,
  type PlacedMark,
  rowMarks,
  type RowMark,
  type RowSpot,
} from "./date-timeline.ts";
import classes from "./dates-timeline.module.css";
import { MenuTitle } from "./draft-details.tsx";
import type { DraftLike } from "./draft-marks.ts";
import {
  type RecordMenu,
  RecordMenuAtPoint,
  RecordMoreButton,
  useRecordMenu,
} from "./menu-opening.tsx";
import { timelineClasses } from "./page-styles.ts";
import { CopyLinkItem } from "./record-key.tsx";
import { releaseColourStyle } from "./releases.ts";
import { joined } from "./side-panel.tsx";
import { MarkedItem, useBesideLive } from "./status-mark.tsx";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { TimelineDiamond } from "./timeline-diamond.tsx";
import { TimelineRowName } from "./timeline-row-name.tsx";
import { useTimelineMark } from "./timeline-marks.ts";
import type { Px, TimelineRow } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

// A mark on a row's lane: a diamond on its day, or a faint band over a cycle's days, behind the row's
// line. Its tip gives each column it stands for, a line each.
function DatesMark({ mark }: { mark: PlacedMark }) {
  const { band, left, right, follows, tips } = mark;
  const words = {
    ...useTimelineMark(),
    ...{ [tipAttribute]: tips.join("\n") },
    children: <VisuallyHidden>{tips.join(". ")}</VisuallyHidden>,
  };
  return band ? (
    <li
      className={joined(
        timelineClasses.timelineCycleBlock,
        classes.band,
        follows && classes.follows,
      )}
      style={{ left: pixels(left), width: pixels(right - left) }}
      {...words}
    />
  ) : (
    <TimelineDiamond
      as="li"
      left={pixels(left)}
      className={classes.diamond}
      {...words}
    />
  );
}

// A record on the timeline, as its page gives it.
export interface DatesRow {
  id: string;
  name: string;
  colour: PaletteColour;
  // Where its values fall as the view shows them, each named by its column, and, where a draft moves
  // them, as they are live.
  spots: readonly RowSpot[];
  live?: readonly RowSpot[] | undefined;
  draft?: DraftLike | undefined;
  // Its key, for Copy link, once saved.
  link?: RecordKeyOf | undefined;
}

// The room under a lane's diamonds, and above its names.
const lanePadding = 8;

const pixels = (at: number) => `${String(at)}px`;

// How far in a band starting a Live lane leaves Live's dot.
const bandDotInset = 4;

// One lane of a row's marks: its bands, the line over them from the first mark to the last, its
// diamonds over that, and each mark's names above where laneLayout finds room, all inside the track,
// its lines of names as tall as the text.
function MarksLane({
  name,
  marks,
  from,
  px,
  width,
  live,
}: {
  name: string;
  marks: readonly RowMark[];
  from: string;
  px: Px;
  // The track's width, which the names and marks stay inside.
  width: number;
  live: boolean;
}) {
  const layout = laneLayout(
    marks,
    (day, through) => px.of(daysBetween(from, day) + through),
    width,
    live ? liveReach : diamondReach,
  );
  const first = layout.marks.at(0);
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
            height: `calc(var(--dates-foot) + ${pixels(lanePadding)})`,
          } as CSSProperties
        }
        aria-label={live ? `${name} as it is live` : name}
      >
        {first !== undefined && live && (
          <li
            className={classes.liveMark}
            style={{
              left: pixels(
                first.band
                  ? Math.max(first.left + bandDotInset, liveReach)
                  : first.left,
              ),
            }}
          >
            <MarkedItem tone="live" />
          </li>
        )}
        {layout.marks.map((mark) => (
          <DatesMark key={mark.key} mark={mark} />
        ))}
        {/* After the bands, so it is drawn over them. */}
        {layout.line !== undefined && (
          <li
            className={classes.span}
            style={{
              left: pixels(layout.line.left),
              width: pixels(layout.line.right - layout.line.left),
            }}
            aria-hidden
          />
        )}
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

// A row's label: its coloured name, with its draft's marks, which shows its details, then, on a
// screen that can't be pointed at, the ⋯ that opens its menu.
function DatesLabel({
  row,
  onShowDetails,
  menu,
}: {
  row: DatesRow;
  onShowDetails: (id: string) => void;
  menu: RecordMenu;
}) {
  return (
    <span className={classes.label}>
      <TimelineRowName
        record={row.id}
        name={row.name}
        draft={row.draft}
        onOpen={() => {
          onShowDetails(row.id);
        }}
        onKeyDown={(event) => {
          menu.onMenuKey(row.id, event);
        }}
      >
        <ColouredName colour={row.colour}>{row.name}</ColouredName>
      </TimelineRowName>
      <span className={classes.touchMore}>
        <RecordMoreButton menu={menu} record={row.id} name={row.name} />
      </span>
    </span>
  );
}

// The menu of the row last opened, at its point.
function DatesRowMenu({
  rows,
  menu,
  onShowDetails,
  onRemove,
}: {
  rows: readonly DatesRow[];
  menu: RecordMenu;
  onShowDetails: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <RecordMenuAtPoint
      menu={menu}
      items={(key) => {
        const row = rows.find(({ id }) => id === key);
        return (
          row !== undefined && (
            <>
              <MenuTitle>{row.name}</MenuTitle>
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
          )
        );
      }}
    />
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
  const besideLive = useBesideLive();
  const menu = useRecordMenu();
  const drawn = useMemo(() => {
    const marked = rows.map((row) => {
      const marks = rowMarks(row.spots);
      const liveSpots = besideLive ? row.live : undefined;
      const live = rowMarks(liveSpots ?? []);
      return {
        row,
        range: marksRange([...marks, ...live]),
        lanes: [
          ...markLanes(marks).map((lane) => ({ marks: lane, live: false })),
          ...(liveSpots === undefined ? [] : markLanes(live)).map((lane) => ({
            marks: lane,
            live: true,
          })),
        ],
      };
    });
    return {
      range: marksRange(
        marked.flatMap(({ range }) => (range === undefined ? [] : [range])),
      ),
      ordered: lanesInOrder(marked, ({ range }) => range),
    };
  }, [rows, besideLive]);
  const { range } = drawn;
  const timelineRows = useMemo(
    () =>
      drawn.ordered.map(({ row, lanes }): TimelineRow => ({
        id: row.id,
        name: row.name,
        label: (
          <DatesLabel row={row} onShowDetails={onShowDetails} menu={menu} />
        ),
        onContextMenu: (event) => {
          menu.openFrom(row.id, event);
        },
        lanes: (px, from, days) => (
          <div className={classes.lanes} style={releaseColourStyle(row.colour)}>
            {lanes.map(({ marks, live }, at) => (
              <MarksLane
                // A row's lanes keep their order.
                key={at}
                name={row.name}
                marks={marks}
                from={from}
                px={px}
                width={px.of(days)}
                live={live}
              />
            ))}
          </div>
        ),
      })),
    [drawn, onShowDetails, menu],
  );
  return (
    <>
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
      <DatesRowMenu
        rows={rows}
        menu={menu}
        onShowDetails={onShowDetails}
        onRemove={onRemove}
      />
    </>
  );
}
