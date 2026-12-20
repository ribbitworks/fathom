// SPDX-License-Identifier: Apache-2.0

// The monthly grid of people by month, as Capacity's Feature teams and Allocations show it.

import {
  type DecidedKind,
  type MonthRange,
  monthOf,
  monthsBetween,
} from "@fathom/shared";
import { Center, Loader } from "@mantine/core";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import type { CellChange } from "./cell-kinds.tsx";
import { LoadProblem } from "./load-problem.tsx";
import {
  monthCount,
  peopleAndHires,
  peopleAndHiresInGroup,
  peopleKinds,
  type RowKinds,
} from "./people-rows.ts";
import { type TableScroll, useTableScroll } from "./grid-layout.ts";
import { RecordGrid } from "./record-grid.tsx";
import { useSteady, useSteadyValue } from "./steady.ts";
import type { RecordActions, RecordTable } from "./record-table.ts";
import type { SidePanel } from "./side-panel.tsx";
import type { SavedViews, ViewChoice } from "./views-menu.tsx";
import { keptAs, type ShownTime } from "./saved-views.tsx";
import { formatMonth } from "./day-formats.ts";
import type { ApplyView, View } from "./table-view.ts";
import { TableTips } from "./table-tips.tsx";
import { type ValueStore, valueStore } from "./value-store.ts";
import {
  columnsOnScreen,
  countedColumn,
  scrollTargetFor,
  type MonthQuarter,
  monthQuarters,
  quarterPeriod,
  quarterSteps,
} from "./month-strip.ts";
import type { GridRow, MonthRow } from "./team-months.tsx";
import type { GridExportAccess } from "./month-grid-export.ts";
import { pageClasses } from "./page-styles.ts";
import { quarterWords, stillChosen, TimelineStrip } from "./timeline-strip.tsx";

// What a page gives the grid it shows.
export interface MonthGridProps {
  // The class of each classified detail, and whether the reader is sent the hiring plan, which an
  // export's question names the details its file holds by.
  exportAccess: GridExportAccess;
  // Whether the reader may group rows by manager, which shows later months' managers.
  byManager: boolean;
  // Whether the reader may group Allocations by what each is allocated to, whose hours tell the
  // planning settings, and so only with them.
  groupsByWork?: boolean;
  // Whether the reader reads features, and so the releases Features groups them by.
  readsReleases?: boolean;
  now: string;
  view: View;
  onView: (view: View, replace?: boolean) => void;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: ApplyView;
  canShareViews: boolean;
  // The first day of the month the grid shows, as the address keeps it; none for the current month.
  day?: string | undefined;
  // Keeps the month the grid shows in the address, replacing its entry; none for the current month.
  onDay: (day: string | undefined) => void;
}

// The month a grid opens on: the one asked for while the grid holds it, or else the current month.
const openingMonth = (
  asked: string | undefined,
  now: string,
  range: MonthRange,
): string =>
  asked !== undefined &&
  monthOf(asked) >= range.from &&
  monthOf(asked) <= range.to
    ? monthOf(asked)
    : monthOf(now);

// The month a grid opens on, and how many times the address has moved it, so applying a view moves
// the grid to its month even when the address's month stays the same.
export interface OpeningMonth {
  month: string;
  applied: number;
}

// The month a grid opens on, the month its count is for, which only the count and saving a view
// read, so scrolling never redraws the table, and the month kept by a view saved there. The grid
// writes the month counted to the address, and moves only to a month it didn't write itself.
export function useViewMonths({
  day,
  now,
  range,
  onApply,
  onDay,
}: {
  day: string | undefined;
  now: string;
  range: MonthRange;
  onApply: ApplyView;
  onDay: (day: string | undefined) => void;
}): {
  opening: OpeningMonth;
  counted: ValueStore<string, string>;
  time: ShownTime;
  onApply: ApplyView;
} {
  const month = openingMonth(day, now, range);
  const [opening, setOpening] = useState<OpeningMonth>({ month, applied: 0 });
  const [counted] = useState(() =>
    valueStore<string>((kept, next) => kept === next, month),
  );
  const addressed = useRef(month);
  // Months written and not yet named by the address, oldest first, so an address catching up on an
  // earlier one doesn't pull the grid back.
  const written = useRef<string[]>([]);
  const moveTo = useCallback((to: string) => {
    addressed.current = to;
    written.current = [];
    setOpening((before) => ({ month: to, applied: before.applied + 1 }));
  }, []);
  useLayoutEffect(() => {
    const own = written.current.indexOf(month);
    if (own !== -1) written.current = written.current.slice(own + 1);
    else if (month !== addressed.current) moveTo(month);
  }, [month, moveTo]);
  const onDayNow = useSteady(onDay);
  const today = `${monthOf(now)}-01`;
  useEffect(
    () =>
      counted.subscribe(() => {
        const shown = counted.get();
        if (shown === addressed.current) return;
        addressed.current = shown;
        written.current.push(shown);
        onDayNow(keptAs(`${shown}-01`, today));
      }),
    [counted, today, onDayNow],
  );
  const time = useMemo(
    (): ShownTime => ({
      kept: "month",
      shown: () => `${counted.get()}-01`,
      asked: day,
      today,
    }),
    [counted, day, today],
  );
  const onApplyMoving = useCallback<ApplyView>(
    (view, id, replace, kept) => {
      moveTo(openingMonth(kept, now, range));
      onApply(view, id, replace, kept);
    },
    [onApply, moveTo, now, range],
  );
  return { opening, counted, time, onApply: onApplyMoving };
}

// A month grid has no added columns, keeping the same empty lists from one drawing to the next, so
// its rows can tell it is unchanged.
const noFields: [] = [];
const noOrder: [] = [];
const noLists: [] = [];

export function MonthGrid<Rec extends GridRow>({
  what,
  reads,
  table,
  records,
  actions,
  canEdit,
  now,
  range,
  opening,
  counted: countedMonth,
  view: asked,
  onView,
  views,
  viewChoices,
  rowActions = false,
  panels,
  approves,
  exported,
  counting,
}: {
  // What the grid's count counts, such as people and planned hires.
  counting: GridCounting<Rec>;
  // What an export of the grid holds and is recorded as; a grid without it offers no export.
  exported?: RecordTable<Rec, CellChange, CellChange>["exported"];
  // The kinds of draft the reader's role approves and rejects, offered from each row's menu and the
  // Draft menu.
  approves?: readonly DecidedKind[] | undefined;
  // What could not be loaded, such as "the allocations".
  what: string;
  reads: readonly Pick<UseQueryResult, "isError" | "refetch">[];
  table: RecordTable<Rec, CellChange, CellChange> | undefined;
  records: Rec[];
  actions: RecordActions<Rec, CellChange, CellChange>;
  canEdit: boolean;
  now: string;
  // The months the grid holds.
  range: MonthRange;
  // The month the grid opens on, and the month its count is for, as `useViewMonths` gives them.
  opening: OpeningMonth;
  counted: ValueStore<string, string>;
  view: View;
  onView: (view: View, replace?: boolean) => void;
  // The grid's saved views, and the dialogs that name and delete them.
  views: { saved: SavedViews; dialogs: ReactNode };
  // Choices of which rows the grid shows, last in the Views menu.
  viewChoices?: readonly ViewChoice[];
  // Whether each row has its ⋯, offering what the table's menu items give, such as New allocation.
  rowActions?: boolean;
  // Side panels the page opens beside the grid, such as New allocation.
  panels?: readonly SidePanel[] | undefined;
}) {
  // The view as asked, kept the same while the address changes in other ways, such as for a panel
  // beside the grid, so its rows needn't be drawn again.
  const view = useSteadyValue(asked);
  const countedTable = useMemo(
    () =>
      table === undefined
        ? undefined
        : {
            ...countedBy(table, counting),
            ...(exported === undefined ? {} : { exported }),
          },
    [table, exported, counting],
  );
  const months = useMemo(
    () => monthsBetween(range.from, range.to),
    [range.from, range.to],
  );
  const count = useCallback(
    (rows: readonly Rec[], shown?: readonly Rec[]) => (
      <CountInView
        rows={rows}
        shown={shown}
        month={countedMonth}
        months={months}
        counting={counting}
      />
    ),
    [countedMonth, months, counting],
  );
  // Kept the same, as is the strip above, so the table needn't be drawn again whenever the page is,
  // as when a panel opens beside it.
  const onViewNow = useSteady(onView);
  const above = useCallback(
    () => (
      <MonthStrip
        range={range}
        now={now}
        opening={opening}
        onCountedMonth={countedMonth.set}
      />
    ),
    [range, now, opening, countedMonth],
  );
  if (reads.some(({ isError }) => isError)) {
    return (
      <LoadProblem
        what={what}
        onRetry={() => {
          for (const read of reads) {
            if (read.isError) void read.refetch();
          }
        }}
      />
    );
  }
  if (table === undefined || countedTable === undefined) {
    return (
      <Center p="xl">
        <Loader aria-label="Loading" />
      </Center>
    );
  }
  return (
    <TableTips>
      <RecordGrid
        records={records}
        table={countedTable}
        count={count}
        countNarrowed={count}
        fields={noFields}
        order={noOrder}
        lists={noLists}
        canEdit={canEdit}
        canAdd={false}
        rowActions={rowActions}
        panels={panels}
        {...(approves === undefined ? {} : { approves })}
        canEditColumns={false}
        actions={actions}
        view={view}
        onView={onViewNow}
        saved={views.saved}
        viewChoices={viewChoices}
        opensAtColumn={scrollTargetFor(opening.month, range.from)}
        withDrafts
        columnBorders
        above={above}
      />
      {views.dialogs}
    </TableTips>
  );
}

// What a grid counts: two kinds of row, the second picked out, and the rows counted in a month.
export interface GridCounting<Rec> {
  kinds: RowKinds;
  isSecond: (row: Rec) => boolean;
  inMonth: (row: Rec, month: string) => boolean;
}

// People and planned hires alike: those employed in the month and the planned hires expected by
// then.
export const peopleCounting: GridCounting<
  Pick<MonthRow, "outside" | "plannedHire">
> = {
  kinds: peopleKinds,
  isSecond: (row) => row.plannedHire === true,
  inMonth: (row, month) => !row.outside.has(month),
};

function countedBy<Rec extends GridRow>(
  table: RecordTable<Rec, CellChange, CellChange>,
  { kinds, isSecond }: GridCounting<Rec>,
): RecordTable<Rec, CellChange, CellChange> {
  return {
    ...table,
    countKinds: peopleAndHires(isSecond, kinds),
    countInGroup: peopleAndHiresInGroup(isSecond, kinds),
  };
}

// What a grid counts in a month, of all the rows and, while something narrows them, of those shown,
// as the rows stay put while the month changes.
export function monthGridCount<Rec>(
  month: string,
  rows: readonly Rec[],
  shown: readonly Rec[] | undefined,
  { kinds, isSecond, inMonth }: GridCounting<Rec>,
): string {
  const counted = (some: readonly Rec[]) =>
    some.filter((row) => inMonth(row, month));
  return monthCount(
    formatMonth(month),
    isSecond,
    counted(rows),
    shown === undefined ? undefined : counted(shown),
    kinds,
  );
}

// The count for the month counted, kept as wide as the widest month's, drawn hidden in the same
// place, so moving to a month with a shorter count never moves what comes after it, such as the
// table, up a line.
function CountInView<Rec>({
  rows,
  shown,
  month,
  months,
  counting,
}: {
  rows: readonly Rec[];
  shown?: readonly Rec[] | undefined;
  month: ValueStore<string, string>;
  months: readonly string[];
  counting: GridCounting<Rec>;
}) {
  const counted = useSyncExternalStore(month.subscribe, month.get);
  const everyCount = useMemo(
    () => [
      ...new Set(
        months.map((one) => monthGridCount(one, rows, shown, counting)),
      ),
    ],
    [months, rows, shown, counting],
  );
  return (
    <span className={pageClasses.steadyCount}>
      {everyCount.map((words) => (
        <span
          key={words}
          className={pageClasses.steadyRoom}
          data-room={words}
        />
      ))}
      <span>{monthGridCount(counted, rows, shown, counting)}</span>
    </span>
  );
}

// Where each month's column is in the table, from its heading.
function monthPlaces(box: HTMLElement, months: readonly string[]) {
  const headings = new Map(
    [...box.querySelectorAll<HTMLElement>("th[data-column]")].map((heading) => [
      heading.dataset.column,
      heading,
    ]),
  );
  return months.flatMap((month) => {
    const heading = headings.get(month);
    return heading === undefined
      ? []
      : [{ key: month, left: heading.offsetLeft, width: heading.offsetWidth }];
  });
}

interface OnScreen {
  months: string[];
  scrolled: number;
  furthest: number;
  // How far the grid was scrolled when first laid out, where it opens.
  opened: number | undefined;
  // The month the count is for, as the grid scrolls by hand.
  counted: string | undefined;
}

// The grid's months whose columns are on screen, and how far it is scrolled, read from the table
// at most once a frame as it scrolls, resizes or its columns change.
function useOnScreen(months: readonly string[], scroll: TableScroll) {
  const [onScreen, setOnScreen] = useState<OnScreen>({
    months: [],
    scrolled: 0,
    furthest: 0,
    opened: undefined,
    counted: undefined,
  });
  const { box, frozenWidth } = scroll;
  useLayoutEffect(() => {
    let stop: (() => void) | undefined;
    let watched = true;
    // Once the table has its scrolling box, which it gets after the strip's effects run, and has
    // scrolled to where it opens, in its own layout effect, but before the browser paints, so what
    // is in view shows in the first drawing.
    queueMicrotask(() => {
      const scroller = box();
      if (!watched || scroller === null) return;
      const measure = () => {
        const places = monthPlaces(scroller, months);
        const next = {
          months: columnsOnScreen(places, {
            scrolled: scroller.scrollLeft,
            room: scroller.clientWidth,
            frozenWidth,
          }),
          counted: countedColumn(places, {
            scrolled: scroller.scrollLeft,
            frozenWidth,
          }),
          scrolled: scroller.scrollLeft,
          furthest: scroller.scrollWidth - scroller.clientWidth,
        };
        setOnScreen((before) =>
          before.opened !== undefined &&
          before.scrolled === next.scrolled &&
          before.furthest === next.furthest &&
          before.months.join() === next.months.join() &&
          before.counted === next.counted
            ? before
            : { ...next, opened: before.opened ?? next.scrolled },
        );
      };
      // Then at most once a frame, once the browser has laid the table out to draw it, so moving
      // from cell to cell never makes it lay the whole table out again.
      let frame = 0;
      const soon = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(measure);
      };
      flushSync(measure);
      scroller.addEventListener("scroll", soon);
      const watching = new ResizeObserver(soon);
      watching.observe(scroller);
      watching.observe(scroller.querySelector("table") as HTMLTableElement);
      stop = () => {
        cancelAnimationFrame(frame);
        scroller.removeEventListener("scroll", soon);
        watching.disconnect();
      };
    });
    return () => {
      watched = false;
      stop?.();
    };
  }, [box, months, frozenWidth]);
  return onScreen;
}

// The strip of the grid's quarters: a quarter chosen, or reached by an arrow, is scrolled to just
// after the frozen columns and selected until the grid moves elsewhere; Today goes back to the
// current month, and a saved view applied goes to the month it opens on. Drawn again only when its
// months, today, that month or the table's scrolling change, not each time the grid is, such as when
// focus moves from cell to cell.
const MonthStrip = memo(function MonthStrip({
  range,
  now,
  opening,
  onCountedMonth,
}: {
  range: MonthRange;
  now: string;
  opening: OpeningMonth;
  onCountedMonth: (month: string) => void;
}) {
  const scroll = useTableScroll();
  const months = useMemo(
    () => monthsBetween(range.from, range.to),
    [range.from, range.to],
  );
  const quarters = useMemo(() => monthQuarters(months), [months]);
  const onScreen = useOnScreen(months, scroll);
  const quarterOf = useCallback(
    (month: string) =>
      quarters.find(({ months: held }) => held.includes(month))?.start,
    [quarters],
  );
  const current = quarterOf(monthOf(now));
  // The quarter last chosen, the month the grid was moved to, and where the grid then was. The grid
  // opens at its opening month, as Today goes back to the current one, so that month's quarter is
  // chosen from the first, until the grid moves from where it opened.
  const [chosen, setChosen] = useState<
    { key: string; month: string; left: number | undefined } | undefined
  >(() => {
    const key = quarterOf(opening.month);
    return key === undefined
      ? undefined
      : { key, month: opening.month, left: undefined };
  });
  // Where the grid was when the quarter was chosen, or, for the one chosen as it opens, where it
  // opened, once known.
  const chosenLeft = chosen?.left ?? onScreen.opened;
  const stillThere =
    chosen !== undefined &&
    (chosenLeft === undefined ||
      stillChosen(
        { key: chosen.key, left: chosenLeft },
        chosen.key,
        onScreen.scrolled,
      ));
  // The month the count is for: the one the grid was moved to while it stays there, even where its
  // end keeps that month from showing second, or else the one in view as it scrolls by hand.
  const counted = stillThere ? chosen.month : onScreen.counted;
  useLayoutEffect(() => {
    if (counted !== undefined) onCountedMonth(counted);
  }, [onCountedMonth, counted]);
  // Its heading is filled as the strip's chosen quarter is; marked on the heading itself, so
  // scrolling never redraws the table.
  useLayoutEffect(() => {
    const heading =
      counted === undefined
        ? null
        : scroll
            .box()
            ?.querySelector<HTMLElement>(`th[data-column="${counted}"]`);
    heading?.setAttribute("data-counted", "");
    return () => {
      heading?.removeAttribute("data-counted");
    };
  }, [counted, scroll, onScreen]);
  const goTo = (month: string, quarter: string) => {
    scroll.scrollTo(scrollTargetFor(month, range.from));
    const left = (scroll.box() as HTMLDivElement).scrollLeft;
    setChosen({ key: quarter, month, left });
  };
  // A saved view applied while the grid shows moves it to the month the view opens on.
  const goToNow = useSteady(goTo);
  const openedOn = useRef(opening);
  useLayoutEffect(() => {
    if (openedOn.current === opening) return;
    openedOn.current = opening;
    // The month opened on is always in one of the grid's quarters.
    quarters
      .filter(({ months: held }) => held.includes(opening.month))
      .forEach(({ start }) => {
        goToNow(opening.month, start);
      });
  }, [opening, goToNow, quarters]);
  // The arrows step from the month the count is for.
  const { previous, next } = quarterSteps(quarters, counted ?? monthOf(now));
  const stepTo = (quarter: MonthQuarter) => {
    goTo(quarter.months[0], quarter.start);
  };
  return (
    <TimelineStrip
      words={quarterWords}
      periods={quarters.map((quarter) => ({
        ...quarterPeriod(
          quarter,
          (month) => onScreen.months.includes(month),
          monthOf(now),
        ),
        onChoose: () => {
          stepTo(quarter);
        },
        selected: stillThere && chosen.key === quarter.start,
      }))}
      onPrevious={
        previous &&
        (() => {
          stepTo(previous);
        })
      }
      onNext={
        next &&
        (() => {
          stepTo(next);
        })
      }
      onToday={() => {
        goTo(monthOf(now), current ?? monthOf(now));
      }}
    />
  );
});
