// SPDX-License-Identifier: Apache-2.0

// A table's timeline as the shared table keeps it: the rows its view puts on it, drawn from the
// records and Date columns the view shows, and the view with rows added, taken off and put back.

import {
  entriesOf,
  isMonth,
  lastDayOfMonth,
  type RecordKeyOf,
  recordKey,
  rowsShown,
  timelineRef,
  withAll,
  withoutRow,
  withRow,
} from "@fathom/shared";
import { type RowDate, marksTimeline } from "./date-timeline.ts";
import type { DatesRow } from "./dates-timeline.tsx";
import type { DraftLike } from "./draft-marks.ts";
import { shown } from "./grid-columns.tsx";
import type { Column, GridRecord } from "./record-table.ts";
import {
  type Kind,
  type TableColumn,
  type View,
  asText,
} from "./table-view.ts";

// A page's timeline of its table's dates, for a page that can show one in place of the table.
export interface TableTimeline {
  // Whether the page shows the timeline in place of the table, while the table offers one.
  shows: boolean;
  // Hears whether the table offers a timeline, as the Date columns it shows say, so the page shows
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

// A month is marked on its last day, as "needed by March" means by the end of March, and keeps its
// month to be named by.
const dateMarked = (
  kind: Kind,
  value: string,
): Pick<RowDate, "day" | "month"> => {
  if (kind !== "month") return { day: value };
  return isMonth(value)
    ? { day: lastDayOfMonth(`${value}-01`), month: value }
    : { day: "" };
};

// A row's dates, one for each Date or Month column the view shows, named by the column, empty where
// it has none.
const datesOf = <Rec>(
  columns: readonly TableColumn<Rec>[],
  record: Rec,
): RowDate[] =>
  columns
    .filter(({ kind }) => marksTimeline(kind))
    .map((column) => ({
      key: column.key,
      name: column.label,
      ...dateMarked(column.kind, asText(column.value(record) ?? "")),
    }));

// Each row on the timeline the view shows, in the order added, with its dates, its draft, and its
// dates as they are live where the draft moves them.
export function timelineRows<Rec extends Keyed>({
  view,
  records,
  columns,
  table = noRefs,
  nameOf,
  liveOf,
  draftOf,
}: {
  view: View;
  records: readonly Rec[];
  columns: readonly TableColumn<Rec>[];
  table?: RowRefs<Rec>;
  nameOf: (record: Rec) => string;
  liveOf: (record: Rec) => Rec | undefined;
  draftOf: (record: Rec) => DraftLike | undefined;
}): DatesRow[] {
  return rowsShown(entriesOf(onTimelineOf(view)), records, (record) =>
    refsOf(record, table),
  ).map(({ record, colour }) => {
    const dates = datesOf(columns, record);
    const live = liveOf(record);
    const liveDates = live === undefined ? undefined : datesOf(columns, live);
    const moved = liveDates?.some(({ day }, at) => day !== dates.at(at)?.day);
    return {
      id: record.id,
      name: nameOf(record),
      colour,
      dates,
      live: moved === true ? liveDates : undefined,
      draft: draftOf(record),
      link: table.keyOf?.(record),
    };
  });
}
