// SPDX-License-Identifier: Apache-2.0

// A table's timeline as the shared table keeps it: the rows its view puts on it, drawn from the
// records and columns the view shows, and the view with rows added, taken off and put back.

import {
  entriesOf,
  type RecordKeyOf,
  recordKey,
  rowsShown,
  timelineRef,
  withAll,
  withoutRow,
  withRow,
} from "@fathom/shared";
import type { RowSpot } from "./date-timeline.ts";
import type { DatesRow } from "./dates-timeline.tsx";
import type { DraftLike } from "./draft-marks.ts";
import { shown } from "./grid-columns.tsx";
import type { Column, GridRecord } from "./record-table.ts";
import type { TableColumn, View } from "./table-view.ts";
import { type ColumnSpot, sameSpots, spotsOf } from "./timeline-spots.ts";

// A page's timeline of its table's dates, for a page that can show one in place of the table.
export interface TableTimeline {
  // Whether the page shows the timeline in place of the table, while the table offers one.
  shows: boolean;
  // Hears whether the table offers a timeline, as the columns it shows say, so the page shows
  // its switch only then.
  onOffered: (offered: boolean) => void;
}

interface Keyed {
  id: string;
}

// How a table names its rows on the timeline, as its RecordTable does: by each record's key, where
// its kind has one.
export interface RowRefs<Rec> {
  keyOf?: ((record: Rec) => RecordKeyOf | undefined) | undefined;
}

const noRefs = {};

// The ref a row is kept under: its record's key, which stays short in the address, or else its
// identifier.
export function timelineRefOf<Rec extends Keyed>(
  record: Rec,
  refs: RowRefs<Rec> = noRefs,
): string {
  const key = refs.keyOf?.(record);
  return key === undefined ? record.id : recordKey(key);
}

// Every ref a record may be kept under, its identifier too, for a row added before its kind had keys.
const refsOf = <Rec extends Keyed>(record: Rec, refs: RowRefs<Rec>) => [
  ...new Set([timelineRefOf(record, refs), record.id]),
];

// A row's name on the timeline and in what is said of it: its first column's value as the view
// arranges the columns, or else the table's name for it.
export function rowName<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  record: Rec,
  nameOf: (record: Rec) => string,
): string {
  const first = columns.at(0);
  const words = first === undefined ? "" : shown(first, first.value(record));
  return words === "" ? nameOf(record) : words;
}

const onTimelineOf = (view: View): readonly string[] => view.onTimeline ?? [];

// The view with the rows given, keeping none once the last is gone, as a view with none sets none.
const withTimeline = (view: View, timeline: readonly string[]): View => ({
  ...view,
  onTimeline: timeline.length === 0 ? undefined : [...timeline],
});

export const isOnTimeline = <Rec extends Keyed>(
  view: View,
  record: Rec,
  table: RowRefs<Rec> = noRefs,
): boolean => {
  const refs = refsOf(record, table);
  return onTimelineOf(view).some((entry) => refs.includes(timelineRef(entry)));
};

export const viewWithRow = (view: View, ref: string): View =>
  withTimeline(view, withRow(onTimelineOf(view), ref));

// A row taken off, with where it was, so it can be put back in its place and colour.
export interface RemovedRow {
  entry: string;
  at: number;
}

export function viewWithoutRow<Rec extends Keyed>(
  view: View,
  record: Rec,
  table: RowRefs<Rec> = noRefs,
): { view: View; removed: RemovedRow | undefined } {
  const timeline = onTimelineOf(view);
  const refs = refsOf(record, table);
  const at = timeline.findIndex((entry) => refs.includes(timelineRef(entry)));
  const entry = at < 0 ? undefined : timeline.at(at);
  if (entry === undefined) return { view, removed: undefined };
  return {
    view: withTimeline(
      view,
      refs.reduce<readonly string[]>(withoutRow, timeline),
    ),
    removed: { entry, at },
  };
}

export function viewRestoring(
  view: View,
  removed: RemovedRow | undefined,
): View {
  const timeline = onTimelineOf(view);
  if (
    removed === undefined ||
    timeline.some((entry) => timelineRef(entry) === timelineRef(removed.entry))
  ) {
    return view;
  }
  return withTimeline(view, timeline.toSpliced(removed.at, 0, removed.entry));
}

export function viewWithAll<Rec extends Keyed>(
  view: View,
  records: readonly Rec[],
  table: RowRefs<Rec> = noRefs,
): { view: View; added: number; cut: boolean } {
  const { timeline, added, cut } = withAll(
    onTimelineOf(view),
    records
      .filter((record) => !isOnTimeline(view, record, table))
      .map((record) => timelineRefOf(record, table)),
  );
  return { view: withTimeline(view, timeline), added, cut };
}

// Where a row's values fall, each under its column's name, in the columns' order.
const rowSpots = <Rec>(
  columns: readonly TableColumn<Rec>[],
  record: Rec,
  spotsIn: (column: TableColumn<Rec>, record: Rec) => readonly ColumnSpot[],
): RowSpot[] =>
  columns.flatMap((column) =>
    spotsIn(column, record).map((spot) => ({
      key: column.key,
      name: column.label,
      ...spot,
    })),
  );

// Whether a draft moves any of a row's marks, the row's own or one of another record it shows, such as
// its release's. A column showing values other records hold counts only the row's own.
const movedFrom = <Rec, Col extends TableColumn<Rec>>(
  columns: readonly Col[],
  liveColumn: (column: Col) => Col | undefined,
  record: Rec,
  live: Rec,
): boolean =>
  columns.some((column) => {
    const asLive = liveColumn(column);
    return (
      asLive !== undefined &&
      !sameSpots(
        spotsOf(column, record),
        spotsOf(column.linkedLiveSpots === undefined ? asLive : column, live),
      )
    );
  });

// Each row on the timeline the view shows, in the order added, with its marks, its draft, and its
// marks as they are live where a draft moves them.
export function timelineRows<Rec extends Keyed, Col extends TableColumn<Rec>>({
  view,
  records,
  columns,
  table = noRefs,
  nameOf,
  liveColumn,
  liveOf,
  draftOf,
}: {
  view: View;
  records: readonly Rec[];
  columns: readonly Col[];
  table?: RowRefs<Rec>;
  nameOf: (record: Rec) => string;
  // A column as it is live, with its choices and the records it names as they are live; none for one
  // a draft adds.
  liveColumn: (column: Col) => Col | undefined;
  liveOf: (record: Rec) => Rec | undefined;
  draftOf: (record: Rec) => DraftLike | undefined;
}): DatesRow[] {
  return rowsShown(entriesOf(onTimelineOf(view)), records, (record) =>
    refsOf(record, table),
  ).map(({ record, colour }) => {
    const live = liveOf(record);
    const moved =
      live !== undefined && movedFrom(columns, liveColumn, record, live);
    return {
      id: record.id,
      name: nameOf(record),
      colour,
      spots: rowSpots(columns, record, spotsOf),
      live: moved
        ? rowSpots(
            columns.flatMap((column) => liveColumn(column) ?? []),
            live,
            (column, liveRecord) =>
              column.linkedLiveSpots?.(liveRecord) ??
              spotsOf(column, liveRecord),
          )
        : undefined,
      draft: draftOf(record),
      link: table.keyOf?.(record),
    };
  });
}
