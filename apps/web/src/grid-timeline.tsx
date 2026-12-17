// SPDX-License-Identifier: Apache-2.0

// A table's timeline of dates, drawn in place of the shared table.

import { timelineLimit } from "@fathom/shared";
import { Anchor, Menu } from "@mantine/core";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { emptyTimelineWords, offersTimeline } from "./date-timeline.ts";
import { DatesTimeline } from "./dates-timeline.tsx";
import { addedByDraft } from "./drafts.ts";
import { EmptyLine } from "./empty-table.tsx";
import {
  changeMade,
  closeUndoNotice,
  isLatestChange,
  notifySuccess,
  notifyUndoable,
} from "./notices.tsx";
import { count } from "./numbers.ts";
import type {
  Column,
  GridRecord,
  RecordTable,
  ShownRows,
} from "./record-table.ts";
import { isUndo } from "./saving.ts";
import { useSteady } from "./steady.ts";
import type { ChangeView } from "./table-view-changes.ts";
import {
  type RemovedRow,
  type RowRefs,
  type TableTimeline,
  isOnTimeline,
  rowName,
  timelineRefOf,
  timelineRows,
  viewRestoring,
  viewWithAll,
  viewWithoutRow,
  viewWithRow,
} from "./table-timeline.ts";
import type { View } from "./table-view.ts";
import { today } from "./today.ts";

interface TimelineTable<Rec extends GridRecord> extends RowRefs<Rec> {
  one: string;
  noun: string;
  nameOf: (record: Rec) => string;
}

// The view as the page has it now, for what changes it later, such as Undo in a notification, so a
// change made since is kept.
function useViewNow(view: View): RefObject<View> {
  const now = useRef(view);
  useLayoutEffect(() => {
    now.current = view;
  }, [view]);
  return now;
}

// Whether the table is still shown, so what was offered from it, such as a notification's Undo, does
// nothing once it is gone, as after changing page or tab.
function useShown(): RefObject<boolean> {
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  return shown;
}

// How many rows, as the page counts them, such as 1 person or 9 people.
const rowsCounted = (
  table: Pick<TimelineTable<never>, "one" | "noun">,
  n: number,
) => `${count(n)} ${n === 1 ? table.one : table.noun}`;

// Add to timeline, for a record's row menu, while the table offers a timeline and the record isn't
// on it: adds it at once, saying so with Undo, since the table doesn't show the change.
export function useTimelineAdding<Rec extends GridRecord, Change>({
  timeline,
  columns,
  view,
  onView,
  table,
}: {
  timeline: TableTimeline | undefined;
  columns: readonly Column<Rec, Change>[];
  view: View;
  onView: ChangeView;
  table: TimelineTable<Rec>;
}): { offers: boolean; addItems: (record: Rec) => ReactNode[] } {
  const viewNow = useViewNow(view);
  const shown = useShown();
  // The latest change, while it is the row added, whose Undo leaves with the table.
  const added = useRef<number>(undefined);
  useEffect(
    () => () => {
      if (added.current !== undefined && isLatestChange(added.current)) {
        closeUndoNotice();
      }
    },
    [],
  );
  const offers = timeline !== undefined && offersTimeline(columns);
  const addItems = (record: Rec): ReactNode[] =>
    offers && !isOnTimeline(view, record, table)
      ? [
          <Menu.Item
            key="add-to-timeline"
            onClick={() => {
              onView(
                viewWithRow(viewNow.current, timelineRefOf(record, table)),
              );
              added.current = changeMade();
              notifyUndoable(
                `Added ${rowName(columns, record, table.nameOf)} to the timeline.`,
                () => {
                  if (!shown.current) return;
                  onView(viewWithoutRow(viewNow.current, record, table).view);
                },
              );
            }}
          >
            Add to timeline
          </Menu.Item>,
        ]
      : [];
  return { offers, addItems };
}

// What the shared table takes from its timeline while the page shows it: what is drawn in place of
// the table, and what the Views menu offers then, given the records shown.
export interface GridTimeline<Rec extends GridRecord> {
  body: ((shown: ShownRows<Rec>) => ReactNode) | undefined;
  addAll: ((records: readonly Rec[]) => ReactNode) | undefined;
}

// The row taken off last, put back by Cmd+Z or Ctrl+Z while that is still the latest change made on
// the page and the timeline is as the removal left it, as the page's other changes are undone.
interface LastRemoval {
  removed: RemovedRow;
  change: number;
  left: string;
}

// The rows on the timeline, as one string, to tell whether they have changed.
const rowsOn = (view: View) => (view.onTimeline ?? []).join(" ");

// Each record once, though grouping shows it under several headings.
const onceEach = <Rec extends GridRecord>(records: readonly Rec[]) => [
  ...new Map(records.map((record) => [record.id, record])).values(),
];

// The timeline drawn in place of the table while the page shows it, and Add all to the timeline for
// the Views menu then.
export function useGridTimeline<Rec extends GridRecord, Change, Request>({
  timeline,
  offers,
  records,
  columns,
  liveColumn,
  view,
  onView,
  table,
  leavesOut,
}: {
  timeline: TableTimeline | undefined;
  offers: boolean;
  // Every record the table has, which a row's menu acts on.
  records: readonly Rec[];
  columns: readonly Column<Rec, Change>[];
  liveColumn: (column: Column<Rec, Change>) => Column<Rec, Change>;
  view: View;
  onView: ChangeView;
  table: RecordTable<Rec, Change, Request>;
  leavesOut: boolean;
}): GridTimeline<Rec> {
  const viewNow = useViewNow(view);
  const lastRemoval = useRef<LastRemoval>(undefined);
  const onOffered = timeline?.onOffered;
  useLayoutEffect(() => {
    onOffered?.(offers);
  }, [onOffered, offers]);
  const shows = offers && timeline?.shows === true;
  useEffect(() => {
    if (!shows) return;
    const onKey = (event: KeyboardEvent) => {
      const last = lastRemoval.current;
      if (
        last === undefined ||
        !isLatestChange(last.change) ||
        !isUndo(event)
      ) {
        return;
      }
      lastRemoval.current = undefined;
      // Since removed, the view may have changed otherwise, such as by Clear view or another saved
      // view, which the row is not put back into.
      if (rowsOn(viewNow.current) !== last.left) return;
      event.preventDefault();
      onView(viewRestoring(viewNow.current, last.removed));
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [shows, onView, viewNow]);
  // The record a row on the timeline is, always one of the table's, since only they are drawn: an
  // early return for none could never run.
  const withRecord = (id: string, act: (record: Rec) => void) => {
    records.filter((record) => record.id === id).forEach(act);
  };
  const onShowDetails = useSteady((id: string) => {
    withRecord(id, (record) => table.showDetails?.(record));
  });
  const onRemove = useSteady((id: string) => {
    withRecord(id, (record) => {
      const off = viewWithoutRow(viewNow.current, record, table);
      // A row drawn is on the timeline, so it is always taken off.
      const removed = off.removed as RemovedRow;
      lastRemoval.current = {
        removed,
        change: changeMade(),
        left: rowsOn(off.view),
      };
      onView(off.view);
    });
  });
  if (!shows) return { body: undefined, addAll: undefined };
  // Adds every row shown not on the timeline yet, up to its limit, saying so when the limit cuts it
  // short.
  const adding = (shownRecords: readonly Rec[]) => () => {
    const all = viewWithAll(viewNow.current, shownRecords, table);
    onView(all.view);
    if (all.cut) {
      notifySuccess(
        `Added ${rowsCounted(table, all.added)}. A timeline holds ${count(timelineLimit)} at most.`,
      );
    }
  };
  return {
    body: (shown) => {
      const shownOnce = onceEach(shown.records);
      return (
        <DatesTimeline
          title={table.label}
          zoomKey={`${table.label} timeline`}
          today={today()}
          rows={timelineRows({
            view,
            records: shown.records,
            columns,
            table,
            nameOf: (record) => rowName(columns, record, table.nameOf),
            // A column a draft adds moves none of the marks beside it.
            liveColumn: (column) =>
              addedByDraft(column.field) ? column : liveColumn(column),
            liveOf: shown.liveOf,
            draftOf: shown.draftOf,
          })}
          empty={
            <EmptyLine
              words={emptyTimelineWords(table.noun, leavesOut)}
              below={
                shownOnce.length > 0 && (
                  <Anchor
                    component="button"
                    type="button"
                    fz="sm"
                    onClick={adding(shownOnce)}
                  >
                    {shownOnce.length === 1
                      ? `Add 1 ${table.one}`
                      : `Add all ${rowsCounted(table, shownOnce.length)}`}
                  </Anchor>
                )
              }
            />
          }
          onShowDetails={onShowDetails}
          onRemove={onRemove}
        />
      );
    },
    addAll: (shownRecords) =>
      shownRecords.some((record) => !isOnTimeline(view, record, table)) && (
        <Menu.Item onClick={adding(onceEach(shownRecords))}>Add all</Menu.Item>
      ),
  };
}
