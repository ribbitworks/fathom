// SPDX-License-Identifier: Apache-2.0

// The timeline every view with time across it shares, its axis, rows, schedules' layer and strip of
// quarters, as UI Conventions' The shared timeline sets out. It only shows; changes are made
// elsewhere.

import { daysBetween, type ReleaseStream } from "@fathom/shared";
import {
  ActionIcon,
  Group,
  Paper,
  SegmentedControl,
  Text,
  VisuallyHidden,
} from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  recordTableClasses,
  tablePageClasses,
  timelineClasses,
} from "./page-styles.ts";
import { Marks, markStops } from "./timeline-marks.ts";
import { NearRow, timelineView } from "./near-row.tsx";
import { formatDay } from "./day-formats.ts";
import { Icon } from "./icons.tsx";
import {
  type LayerRecord,
  type ReleaseLayerForm,
  useReleaseLayer,
} from "./release-layer.tsx";
import {
  type AxisScale,
  axisScale,
  dayRange,
  type DayRange,
  fits,
  labelPadding,
  type Px,
  pxAt,
  spannedRanges,
  type TimelineFrame,
  timelineAxis,
  timelineFrame,
  timelineQuarters,
  type TimelineRow,
} from "./timeline.ts";
import {
  edgeTolerance,
  quarterWords,
  stillChosen,
  TimelineStrip,
} from "./timeline-strip.tsx";

export type Preset =
  "all" | "year" | "half" | "quarter" | "month" | "week" | "days";

// Each zoom offered, with how many days it shows across the view, so a wider screen shows each day
// wider, and how its axis is cut, naming its own period above the next smaller one. All shows the
// whole timeline, cut as finely as its names fit.
const presets: readonly {
  value: Preset;
  label: string;
  shows: number;
  scale?: AxisScale;
}[] = [
  { value: "all", label: "All", shows: Infinity },
  { value: "year", label: "Year", shows: 3 * 365, scale: "halves" },
  { value: "half", label: "6 months", shows: 2 * 365, scale: "quarters" },
  { value: "quarter", label: "Quarter", shows: 365, scale: "months" },
  { value: "month", label: "Month", shows: 180, scale: "weeks" },
  { value: "week", label: "Week", shows: 42, scale: "weeks" },
  { value: "days", label: "Days", shows: 14, scale: "days" },
];

// Zooming in or out shows a third less, or half as much again; never less than two weeks.
const zoomStep = 1.5;
const leastShown = 14;

// The zoom kept: an offered zoom, or how many days the view shows after zooming in or out.
type Zoom = Preset | number;

// The offered zoom kept, or none after zooming in or out.
const presetOf = (zoom: Zoom) => presets.find(({ value }) => value === zoom);

// Whether a zoom kept is one the timeline knows: an offered one, or a number of days.
const known = (zoom: unknown): zoom is Zoom =>
  typeof zoom === "number" || presets.some(({ value }) => value === zoom);

// How many days the view shows at a zoom, no more than the whole timeline.
const shownDays = (zoom: Zoom, days: number): number =>
  Math.min(presetOf(zoom)?.shows ?? Math.max(zoom as number, leastShown), days);

// The least room for the tracks, so a narrow screen still shows a few weeks.
const leastRoom = 320;

// The rows' labels' column, which the tracks scroll under, wide enough for most streams' names with
// their marks, such as a Retired box, on one line; a longer name is cut short, its marks kept.
const namesWidth = 180;

// A day held halfway across the view while the zoom or the view's width changes, counted from
// 1970-01-01, so it stays put when the timeline's first day moves.
type Anchor = number;

const epochDay = (day: string) => daysBetween("1970-01-01", day);

// Today, and a quarter chosen in the strip, go a sixth of the way across, so what came just before
// stays in sight.
const todayShare = 1 / 6;

const noStreams: readonly ReleaseStream[] = [];

// The day in the middle of the view, counted from 1970-01-01, when scrolled this far.
const middleDay = (
  frame: TimelineFrame,
  scrollLeft: number,
  { px, room }: { px: Px; room: number },
): Anchor => epochDay(frame.from) + (scrollLeft + room / 2) / px.day;

// The furthest the view scrolls, with the timeline's end at its right edge.
const furthestScroll = (
  frame: TimelineFrame,
  { px, room }: { px: Px; room: number },
) => Math.max(0, px.of(frame.days) - room);

// A group of rows, named for assistive technology, such as Release streams.
interface RowGroup {
  name: string;
  rows: readonly TimelineRow[];
}

export function TimelineView({
  title,
  zoomKey,
  today,
  releaseStreams = noStreams,
  layerForm,
  onOpen,
  rows,
  spanWhileEmpty,
  defaultZoom = "year",
  empty,
}: {
  title: string;
  // Where the zoom is kept in the browser.
  zoomKey: string;
  today: string;
  // The release streams whose cycles and releases are shown first, as a layer, each with its
  // drafts, shown as the Draft view around the timeline shows them.
  releaseStreams?: readonly ReleaseStream[];
  layerForm: ReleaseLayerForm;
  // Opens the record a mark of the release layer stands for, which makes each mark a button.
  onOpen?: ((record: LayerRecord) => void) | undefined;
  // The view's own rows, under the release layer, with the days they cover, none where none has a
  // day, as a table's timeline of rows with no dates.
  rows?: (RowGroup & { range?: DayRange | undefined }) | undefined;
  // The days the timeline spans while it draws nothing.
  spanWhileEmpty?: DayRange | undefined;
  // The zoom it opens at until the reader picks one, such as All for a table's timeline, which
  // frames the whole months holding its rows.
  defaultZoom?: Preset;
  // What it shows under its title while it has no rows and nothing else to draw, in place of
  // nothing at all.
  empty?: ReactNode;
}) {
  const titleId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [marks] = useState(markStops);
  useLayoutEffect(() => {
    if (scroller.current !== null) marks.settle(scroller.current);
  });
  const [kept, setZoom] = useLocalStorage<Zoom>({
    key: zoomKey,
    defaultValue: defaultZoom,
    // Read before the view is first drawn, so it opens at the zoom kept, not at its own first.
    getInitialValueInEffect: false,
  });
  // A zoom kept that the timeline no longer offers opens at the view's own.
  const zoom = known(kept) ? kept : defaultZoom;
  // The tracks' width in the view, known once the view is drawn.
  const [room, setRoom] = useState<number>();
  // None while today is held a sixth of the way across, until the reader scrolls.
  const anchor = useRef<Anchor>(undefined);
  // Where the timeline last scrolled the view itself, so only the reader's scrolling moves the
  // anchor.
  const scrolledTo = useRef<number>(undefined);
  const { range: layerRange, rows: layerRows } = useReleaseLayer(
    releaseStreams,
    today,
    layerForm,
    onOpen,
  );
  // The frame is built from days alone, so a view handing over equal streams or rows anew on each
  // render doesn't rebuild the axis, the quarters and the strip.
  const frame = useMemo(
    () =>
      timelineFrame(
        spannedRanges(
          [
            dayRange(layerRange?.first, layerRange?.last),
            dayRange(rows?.range?.first, rows?.range?.last),
          ],
          dayRange(spanWhileEmpty?.first, spanWhileEmpty?.last),
        ),
        today,
      ),
    [
      layerRange?.first,
      layerRange?.last,
      rows?.range?.first,
      rows?.range?.last,
      spanWhileEmpty?.first,
      spanWhileEmpty?.last,
      today,
    ],
  );
  const groups = useMemo(() => {
    if (frame === undefined) return [];
    const releaseRows = layerRows(frame.from);
    return [
      ...(releaseRows.length > 0
        ? [{ name: "Schedules", rows: releaseRows }]
        : []),
      ...(rows === undefined ? [] : [rows]),
    ];
  }, [frame, layerRows, rows]);
  const days = frame?.days;
  const shows = days === undefined ? undefined : shownDays(zoom, days);
  const dayWidth =
    room === undefined || shows === undefined ? undefined : room / shows;
  const shown = days !== undefined;
  useLayoutEffect(() => {
    const view = scroller.current;
    if (view === null) return;
    const measure = () => {
      setRoom(Math.max(leastRoom, view.clientWidth - namesWidth));
    };
    measure();
    const watching = new ResizeObserver(measure);
    watching.observe(view);
    return () => {
      watching.disconnect();
    };
  }, [shown]);
  // Opening the page shows today, not the first cycle, which may be years before, as far as the
  // timeline goes.
  const place = (view: HTMLDivElement, width: number, roomNow: number) => {
    const placedFrame = frame as TimelineFrame;
    const { day, share } =
      anchor.current === undefined
        ? { day: placedFrame.today, share: todayShare }
        : { day: anchor.current - epochDay(placedFrame.from), share: 1 / 2 };
    view.scrollLeft = Math.min(
      furthestScroll(placedFrame, { px: pxAt(width), room: roomNow }),
      Math.max(0, day * width - roomNow * share),
    );
    scrolledTo.current = view.scrollLeft;
  };
  useLayoutEffect(() => {
    const view = scroller.current;
    if (view === null || dayWidth === undefined) return;
    place(view, dayWidth, room as number);
  });
  const viewElement = useCallback(() => scroller.current as HTMLDivElement, []);
  const px = useMemo(
    () => (dayWidth === undefined ? undefined : pxAt(dayWidth)),
    [dayWidth],
  );
  if (frame === undefined) {
    const noRows = rows === undefined || rows.rows.length === 0;
    // An empty timeline is a box of its words alone, as an empty table is, its title read out.
    return empty === undefined || !noRows ? null : (
      <section aria-labelledby={titleId}>
        <VisuallyHidden component="h2" id={titleId}>
          {title}
        </VisuallyHidden>
        <Paper withBorder className={recordTableClasses.timelineEmpty}>
          {empty}
        </Paper>
      </section>
    );
  }
  const placed = px === undefined ? undefined : { px, room: room as number };
  // Scrolls the day given a sixth of the way across, as far as the timeline goes, and holds the day
  // then in the middle while zooming.
  const scrollToDay = (at: number, placed: { px: Px; room: number }) => {
    const view = scroller.current as HTMLDivElement;
    view.scrollLeft = Math.min(
      furthestScroll(frame, placed),
      Math.max(0, at * placed.px.day - placed.room * todayShare),
    );
    scrolledTo.current = view.scrollLeft;
    anchor.current = middleDay(frame, view.scrollLeft, placed);
  };
  return (
    <section
      aria-labelledby={titleId}
      className={timelineClasses.timelineSection}
    >
      <Group justify="space-between" wrap="nowrap" mb="xs">
        <Text component="h2" id={titleId} fz="md" fw={600} my={0}>
          {title}
        </Text>
        <Group gap="xs" wrap="nowrap" miw={0}>
          <ActionIcon.Group className={timelineClasses.timelineSteps}>
            <ActionIcon
              variant="default"
              aria-label="Zoom out"
              disabled={shows === days}
              onClick={() => {
                setZoom((shows as number) * zoomStep);
              }}
            >
              <Icon name="minus" size={14} />
            </ActionIcon>
            <ActionIcon
              variant="default"
              aria-label="Zoom in"
              disabled={shows === leastShown}
              onClick={() => {
                setZoom((shows as number) / zoomStep);
              }}
            >
              <Icon name="plus" size={14} />
            </ActionIcon>
          </ActionIcon.Group>
          {/* None is chosen, "", after zooming in or out; choosing one gives an offered zoom. */}
          <div
            className={[
              timelineClasses.timelineZooms,
              tablePageClasses.scrollBars,
            ].join(" ")}
          >
            <SegmentedControl<Preset | "">
              size="xs"
              aria-label="Zoom"
              value={presetOf(zoom)?.value ?? ""}
              onChange={(value) => {
                setZoom(value as Preset);
              }}
              data={presets.map(({ value, label }) => ({ value, label }))}
            />
          </div>
        </Group>
      </Group>
      {placed && (
        <QuarterStrip
          frame={frame}
          view={viewElement}
          px={placed.px}
          room={placed.room}
          onScrollTo={(at) => {
            scrollToDay(at, placed);
          }}
          onToday={() => {
            anchor.current = undefined;
            place(
              scroller.current as HTMLDivElement,
              placed.px.day,
              placed.room,
            );
          }}
        />
      )}
      <Paper withBorder className={timelineClasses.timelinePanel}>
        <div
          ref={scroller}
          {...timelineView}
          className={[
            timelineClasses.timelineScroll,
            tablePageClasses.scrollBars,
          ].join(" ")}
          // Focusable, so the keyboard scrolls it in every browser.
          tabIndex={0}
          role="group"
          aria-labelledby={titleId}
          onScroll={
            placed &&
            (({ currentTarget: { scrollLeft } }) => {
              if (scrollLeft === scrolledTo.current) return;
              anchor.current = middleDay(frame, scrollLeft, placed);
            })
          }
        >
          {placed && (
            <Marks value={marks}>
              <Tracks
                frame={frame}
                groups={groups}
                scale={presetOf(zoom)?.scale ?? axisScale(placed.px.day)}
                px={placed.px}
                today={today}
              />
            </Marks>
          )}
        </div>
      </Paper>
    </section>
  );
}

// The strip of the timeline's quarters, following the view as it scrolls: a quarter chosen, or
// reached by an arrow, is scrolled a sixth of the way across, as far as the timeline goes, and
// selected.
function QuarterStrip({
  frame,
  view,
  px,
  room,
  onScrollTo,
  onToday,
}: {
  frame: TimelineFrame;
  // The view the strip follows, there whenever the strip is.
  view: () => HTMLDivElement;
  px: Px;
  room: number;
  onScrollTo: (at: number) => void;
  onToday: () => void;
}) {
  const quarters = useMemo(() => timelineQuarters(frame), [frame]);
  // Where the view is scrolled to, read from it, since the view also scrolls itself.
  const [left, setLeft] = useState(0);
  // After the timeline places the view, which it does after the strip is drawn, and as it scrolls.
  useEffect(() => {
    const scrolled = view();
    const follow = () => {
      setLeft(scrolled.scrollLeft);
    };
    follow();
    scrolled.addEventListener("scroll", follow);
    return () => {
      scrolled.removeEventListener("scroll", follow);
    };
  }, [view, frame, px, room]);
  // The quarter last chosen, by its first day, and where the view then was, so it shows as selected
  // until the view moves, even when the timeline's end left the view where it was.
  const [chosen, setChosen] = useState<{ key: string; left: number; px: Px }>();
  // Scrolls to a quarter's start, choosing it, or, with no quarter, to the day given, choosing none.
  const scrollTo = (
    quarter: { at: number; day: string } | undefined,
    otherwise: number,
  ) => {
    onScrollTo(quarter?.at ?? otherwise);
    const landed = view().scrollLeft;
    setLeft(landed);
    setChosen(
      quarter === undefined
        ? undefined
        : { key: quarter.day, left: landed, px },
    );
  };
  const isSelected = (day: string) =>
    stillChosen(chosen, day, left) && chosen?.px === px;
  const right = left + room;
  const furthest = furthestScroll(frame, { px, room });
  // Where a quarter chosen lands, a sixth of the way across, which the arrows step from.
  const mark = left + room * todayShare;
  // The last quarter starting before the mark, and the first starting after it.
  const previous = quarters.findLast(
    ({ at }) => px.of(at) < mark - edgeTolerance,
  );
  const next = quarters.find(({ at }) => px.of(at) > mark + edgeTolerance);
  return (
    <TimelineStrip
      words={quarterWords}
      periods={quarters.map(({ day, label, at, days }) => ({
        key: day,
        onChoose: () => {
          scrollTo({ at, day }, at);
        },
        label,
        weight: days,
        inView: px.of(at) < right && px.of(at + days) > left,
        selected: isSelected(day),
        current: frame.today >= at && frame.today < at + days,
      }))}
      onPrevious={
        left <= edgeTolerance
          ? undefined
          : () => {
              scrollTo(previous, 0);
            }
      }
      onNext={
        left >= furthest - edgeTolerance
          ? undefined
          : () => {
              scrollTo(next, frame.days);
            }
      }
      onToday={() => {
        onToday();
        setLeft(view().scrollLeft);
        setChosen(undefined);
      }}
    />
  );
}

// The axis, each group's rows, and today's line, at a scale.
function Tracks({
  frame,
  groups,
  scale,
  px,
  today,
}: {
  frame: TimelineFrame;
  groups: readonly RowGroup[];
  scale: AxisScale;
  px: Px;
  today: string;
}) {
  const axis = useMemo(
    () => timelineAxis(frame, scale, px.day),
    [frame, scale, px.day],
  );
  // Weeks show their days as short marks along the bottom, when far enough apart to see, below the
  // weeks' full lines and spaced by the unrounded day so they never drift beside them.
  const dayMarks =
    scale === "weeks" && px.day >= 8
      ? {
          backgroundImage: `repeating-linear-gradient(to right, var(--mantine-color-default-border) 0 1px, transparent 1px ${String(px.day)}px)`,
          backgroundSize: "100% 5px",
          backgroundPosition: "left bottom",
          backgroundRepeat: "no-repeat",
        }
      : undefined;
  const width = { width: px(frame.days) };
  const tier = (ticks: typeof axis.ticks, style?: CSSProperties) => (
    <div className={timelineClasses.timelineTier} style={style} aria-hidden>
      {ticks.map(({ day, label, short, at, days }) => (
        <span
          key={day}
          className={timelineClasses.timelineTick}
          style={{ left: px(at), width: px(days) }}
        >
          {[label, short].find(
            (words) =>
              words !== undefined &&
              fits(words, px.of(days), labelPadding.axis),
          )}
        </span>
      ))}
    </div>
  );
  return (
    <div
      className={timelineClasses.timeline}
      style={{ "--timeline-label": `${String(namesWidth)}px` } as CSSProperties}
    >
      <div className={timelineClasses.timelineHead}>
        <div className={timelineClasses.timelineLabel} />
        <div className={timelineClasses.timelineTrack} style={width}>
          {axis.above.length > 0 && tier(axis.above)}
          {tier(axis.ticks, dayMarks)}
          <div
            className={timelineClasses.timelineToday}
            style={{ left: px(frame.today) }}
          >
            <VisuallyHidden>Today, {formatDay(today)}</VisuallyHidden>
          </div>
        </div>
      </div>
      <div className={timelineClasses.timelineBody}>
        {/* Before the rows, so what is raised to its level, as a diamond is, draws over it. */}
        <div
          className={timelineClasses.timelineToday}
          style={{
            left: `calc(var(--timeline-label) + ${px(frame.today)})`,
          }}
          aria-hidden
        />
        {groups.map(({ name, rows }) => (
          <ul
            key={name}
            className={timelineClasses.timelineRows}
            aria-label={name}
          >
            {rows.map(({ id, name, label, lanes, onContextMenu }) => (
              <NearRow
                key={id}
                name={name}
                label={label}
                lanes={() => lanes(px, frame.from, frame.days)}
                trackStyle={width}
                onContextMenu={onContextMenu}
              />
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
