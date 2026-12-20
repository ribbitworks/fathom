// SPDX-License-Identifier: Apache-2.0

// The Schedules tab's table, on the shared table.

import {
  capitalized,
  hasEnded,
  type RecordKeyOf,
  type RecordRef,
  type ReleaseStream,
  type Show,
  scheduleColumnNames,
} from "@fathom/shared";
import { configDraftFields } from "./draft-details.tsx";
import {
  creditedBy,
  decidable,
  differingKeys,
  type DraftSelection,
  lastMaker,
  latestDraft,
  noDrafts,
} from "./drafts.ts";
import { retiredLive } from "./lists.ts";
import { draftFieldsOf } from "./plan-table.tsx";
import { cycleChoiceId } from "./projects.ts";
import { featuresColumn, type PlannedFeatures } from "./release-tabs.ts";
import { fieldColumn, withLiveCopies, wordsColumn } from "./grid-columns.tsx";
import {
  type Column,
  type CellRecord,
  type GridDraft,
  readOnlyTableParts,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import {
  draftedStreams,
  liveStreams,
  markedDraft,
  shownColour,
  streamNames,
} from "./releases.ts";
import {
  currentCycle,
  cycleChanges,
  lengthNow,
  nextRelease,
} from "./schedules.ts";
import { endedFacts, factBoxes } from "./status-mark.tsx";
import { type DraftLike, keptIn, takenBackIn } from "./draft-marks.ts";
import type { AnyRecordDraft } from "./record-drafts.ts";
import { streamAsShared } from "./published-drafts.ts";
import { type AddedColumns, heldValues } from "./added-columns.ts";
import type { CellSource } from "./cell-kinds.tsx";
import { addedGroupings, readOnlyAdded } from "./release-tabs.ts";

// What a row shows of its schedule, by column key, as a draft's live values hold it too.
interface StreamValues {
  name: string;
  currentCycle: string;
  // Not a column: the current cycle by its choice, which its features are found by.
  currentCycleId: string;
  cycleStarts: string;
  cycleEnds: string;
  nextRelease: string;
  // Not a column: the next release's colour, so a draft changing it marks Next release.
  nextReleaseColour: string;
  // Not a column: the next release's identifier, which its link opens it by.
  nextReleaseId: string;
  releaseDate: string;
  lengthNow: string;
  endsOn: string;
}

// A row's values with those its schedule holds in added columns.
type LiveValues = StreamValues & CellSource;

export interface StreamRow extends CellRecord, StreamValues {
  draft?: (GridDraft & { live: LiveValues }) | undefined;
  stream: ReleaseStream;
  live: boolean;
}

function valuesOf(stream: ReleaseStream, day: string): LiveValues {
  const now = currentCycle(stream, day);
  const next = nextRelease(stream, day);
  return {
    name: stream.name,
    currentCycle: now?.name ?? "",
    currentCycleId:
      now === undefined ? "" : cycleChoiceId(stream.id, now.startsOn),
    cycleStarts: now?.startsOn ?? "",
    cycleEnds: now?.endsOn ?? "",
    nextRelease: next?.release.name ?? "",
    nextReleaseColour: next?.release.colour ?? "",
    nextReleaseId: next?.release.id ?? "",
    releaseDate: next?.ships ?? "",
    lengthNow: lengthNow(stream, day),
    endsOn: stream.endsOn ?? "",
    ...heldValues(stream),
  };
}

const draftsOf = (
  records: readonly { draft?: AnyRecordDraft | undefined }[],
  show: Show,
) => records.map(({ draft }) => draft).filter(keptIn(show));

const waitingIn = (drafts: readonly DraftLike[]) =>
  drafts.some(({ state }) => state === "waiting");

// One draft standing for several parts' drafts that change the values given: waiting while any
// waits, credited to whoever changed them last.
function partsDraft(
  parts: readonly [AnyRecordDraft, ...AnyRecordDraft[]],
  changedParts: readonly { key: string; drafts: readonly AnyRecordDraft[] }[],
  live: LiveValues,
): GridDraft & { live: LiveValues } {
  return {
    action: "changed",
    state: waitingIn(parts) ? "waiting" : "rejected",
    changed: changedParts.map(({ key }) => key),
    ...lastMaker(parts),
    changedBy: creditedBy(changedParts),
    unpublished: parts.every(({ unpublished }) => unpublished === true),
    needsOtherApprover: parts.some(
      ({ needsOtherApprover }) => needsOtherApprover === true,
    ),
    live,
  };
}

// The row's draft, for its marks alone: the schedule's own, with the columns whose values its parts'
// drafts change, or, when only its parts have drafts, one standing for those that change a value the
// row shows, the next release's colour included, credited to whoever changed them last. A part's
// draft that changes nothing the row shows, such as a later release's colour, leaves it unmarked.
// Each value its parts' drafts change is marked by those drafts alone.
function rowDraft(
  stream: ReleaseStream,
  values: LiveValues,
  live: LiveValues,
  show: Show,
): Pick<StreamRow, "draft" | "cellDrafts"> {
  const patterns = draftsOf(stream.patterns, show);
  const releases = draftsOf(stream.releases, show);
  const own = takenBackIn(stream.draft, show)
    ? undefined
    : markedDraft(stream.draft, stream.retired);
  const differs = (keys: readonly (keyof StreamValues)[]) =>
    differingKeys(values, live, keys);
  // A change of cycles can change the current cycle, how long cycles last, and, moving releases,
  // which ships next; a release's draft can change which ships next and when.
  const byColumn = [
    ...differs(["currentCycle", "cycleStarts", "cycleEnds", "lengthNow"]).map(
      (key) => ({ key, drafts: patterns }),
    ),
    ...[
      ...differs(["nextRelease", "releaseDate"]),
      ...(values.nextRelease === live.nextRelease &&
      values.nextReleaseColour !== live.nextReleaseColour
        ? (["nextRelease"] as const)
        : []),
    ].map((key) => ({
      key,
      drafts: [...patterns, ...releases],
    })),
  ];
  const changedParts = byColumn.filter(
    ({ drafts }) => drafts.length > 0 || own !== undefined,
  );
  const parts = [...new Set(changedParts.flatMap(({ drafts }) => drafts))];
  const cellDrafts = new Map(
    changedParts.flatMap((part) => {
      const [first, ...rest] = part.drafts;
      return first === undefined
        ? []
        : [[part.key, partsDraft([first, ...rest], [part], live)] as const];
    }),
  );
  const marks = cellDrafts.size === 0 ? {} : { cellDrafts };
  if (own !== undefined) {
    return {
      draft: {
        ...own,
        changed: [...own.changed, ...changedParts.map(({ key }) => key)],
        live,
      },
      ...marks,
    };
  }
  const [first, ...rest] = parts;
  if (first === undefined) return {};
  return { draft: partsDraft([first, ...rest], changedParts, live), ...marks };
}

// Each stream's row, from every stream with its drafts, as the Draft view shows it: with every draft
// beside live, as they will make it with them applied, leaving out rejected ones, and as it is with
// every draft under Live only, whose rows the table makes live itself.
export function streamRows(
  streams: readonly ReleaseStream[],
  show: Show,
  day: string,
): StreamRow[] {
  return streams.map((stream) => {
    const [shown = stream] = show === "drafts" ? draftedStreams([stream]) : [];
    const values = valuesOf(shown, day);
    const [live] = liveStreams([stream]);
    const marks = rowDraft(
      stream,
      values,
      live === undefined ? values : valuesOf(live, day),
      show,
    );
    return {
      id: stream.id,
      ...values,
      ...marks,
      stream: shown,
      live: false,
    };
  });
}

// Each row as its schedule is live, without drafts, from the schedule with every draft.
export const liveRows = (
  rows: readonly StreamRow[],
  streams: readonly ReleaseStream[],
  day: string,
): StreamRow[] =>
  rows.flatMap((row) =>
    liveStreams(streams.filter(({ id }) => id === row.id)).map((stream) => ({
      ...row,
      ...valuesOf(stream, day),
      draft: undefined,
      cellDrafts: undefined,
      stream,
      live: true,
    })),
  );

// A schedule's row for its details: as the Draft view shows it, with its drafts, whatever the view,
// which its marks are worked out from, and as it is live, or, while it is only drafted to be added,
// as drafted, so nothing in it is marked beside its own mark; and the latest draft of its cycles,
// which marks those it changes.
export interface ScheduleRows {
  shown: StreamRow;
  drafted: StreamRow;
  live: StreamRow;
  cyclesDraft: AnyRecordDraft | undefined;
}

export function scheduleRows(
  stream: ReleaseStream,
  show: Show,
  day: string,
): ScheduleRows {
  const [drafted] = streamRows([stream], show, day) as [StreamRow];
  const live = liveRows([drafted], [stream], day).at(0) ?? drafted;
  const drafts = cycleChanges(stream, show).map(({ record }) => record.draft);
  return {
    shown: show === "live" ? live : drafted,
    drafted,
    live,
    cyclesDraft: latestDraft(drafts),
  };
}

const statusGroups = {
  current: { key: "current", label: "Current", rank: 0 },
  ended: { key: "ended", label: "Ended", rank: 1 },
  retired: { key: "retired", label: "Retired", rank: 2 },
};

// A stream's status: retired once its retirement is approved, or else ended once its last day has
// passed, or else current.
const statusOf = (stream: ReleaseStream, day: string) => {
  if (retiredLive(stream)) return statusGroups.retired;
  return hasEnded(stream, day) ? statusGroups.ended : statusGroups.current;
};

const groupings = (day: string): RowGrouping<StreamRow>[] => [
  {
    key: "status",
    label: "Status",
    holds: "list",
    of: (row) => [statusOf(row.stream, day)],
  },
];

type StreamColumnKey = Exclude<keyof StreamValues, "nextReleaseColour">;

// The table's columns, in its order, which a schedule's details show too, given the schedules the
// table can show, whose names, current cycles, next releases and cycle lengths their filters offer.
export function streamColumns(
  day: string,
  records: readonly StreamRow[],
  planned?: PlannedFeatures,
): Column<StreamRow, never>[] {
  const column = (
    key: StreamColumnKey,
    label: string,
    kind: "text" | "date",
    emptyLabel?: string,
  ) =>
    fieldColumn<StreamRow, never>(key, kind, {
      label,
      required: false,
      multiple: false,
      choices: [],
      ...(emptyLabel === undefined ? {} : { emptyLabel }),
    });
  // A column with a value of its own for nearly every schedule, not worth breaking down by.
  const valueColumn = (...args: Parameters<typeof column>) => ({
    ...column(...args),
    breaksDown: false,
  });
  // A column listing the words its rows hold, one each or none.
  const listColumn = (key: StreamColumnKey, label: string) => ({
    ...wordsColumn<StreamRow, never>(key, label, records),
    breaksDown: false,
  });
  const ended = factBoxes<StreamRow>((row) => endedFacts(row.stream, day));
  return [
    {
      ...wordsColumn<StreamRow, never>(
        "name",
        scheduleColumnNames.name,
        records,
        {
          required: true,
        },
      ),
      mark: ended.boxes,
      trailingChars: ended.trailingChars,
    },
    listColumn("currentCycle", scheduleColumnNames.currentCycle),
    valueColumn("cycleStarts", scheduleColumnNames.cycleStarts, "date"),
    valueColumn("cycleEnds", scheduleColumnNames.cycleEnds, "date"),
    ...(planned === undefined
      ? []
      : [
          featuresColumn<StreamValues, StreamRow>(
            scheduleColumnNames.features,
            planned,
            ({ currentCycleId }) => [currentCycleId],
            // A draft moving the current cycle moves its first day.
            "cycleStarts",
          ),
        ]),
    {
      ...listColumn("nextRelease", scheduleColumnNames.nextRelease),
      colour: (row) => {
        const next = nextRelease(row.stream, day);
        return next === undefined ? null : shownColour(next.release.colour);
      },
    },
    valueColumn("releaseDate", scheduleColumnNames.releaseDate, "date"),
    listColumn("lengthNow", scheduleColumnNames.lengthNow),
    valueColumn("endsOn", scheduleColumnNames.endsOn, "date", "No end date"),
  ];
}

// The records whose drafts can be decided now, as decisions name them.
export const decidableRefs = (
  type: RecordRef["type"],
  records: readonly {
    id: string;
    draft?: AnyRecordDraft | undefined;
  }[],
): RecordRef[] => records.filter(decidable).map(({ id }) => ({ type, id }));

// Made once, so the table's Key column is made again only when the streams change.
const streamKeyOf = (row: StreamRow): RecordKeyOf => ({
  kind: "schedule",
  keyNumber: row.stream.keyNumber,
});

// The table of streams, read only: streams are changed in their panel.
export function streamTable({
  streams,
  day,
  onOpen,
  menuItems,
  planned,
  added,
  show,
}: {
  // Every stream, with its drafts, whatever the view.
  streams: readonly ReleaseStream[];
  day: string;
  // The view's choice of drafts, which the rows were made for.
  show: Show;
  added: AddedColumns;
  planned?: PlannedFeatures | undefined;
  onOpen: (stream: ReleaseStream) => void;
  // What else a schedule's menu offers, such as retiring it.
  menuItems?: RecordTable<StreamRow, never, undefined>["menuItems"];
}): RecordTable<StreamRow, never, undefined> {
  // A draft's menu words a schedule's values as drafted and as they are live.
  const describedColumns = (row: StreamRow) => [
    ...streamColumns(day, withLiveCopies([row]), planned),
    ...readOnlyAdded<StreamRow>(added),
  ];
  const drafts = (ids: string[]): DraftSelection => ({
    ...noDrafts(),
    records: streams
      .filter(({ id }) => ids.includes(id))
      .flatMap((stream) => [
        ...decidableRefs("release-stream", [stream]),
        ...decidableRefs("cycle-pattern", stream.patterns),
        ...decidableRefs("release", stream.releases),
      ]),
  });
  return {
    ...readOnlyTableParts,
    label: capitalized(streamNames.noun),
    // Named for recording, so no classified column escapes it.
    exported: { recordedAs: "schedules" },
    one: streamNames.one,
    noun: streamNames.noun,
    groupings: [...groupings(day), ...addedGroupings<StreamRow>(added)],
    ownDraft: (row) => (row.stream.draft === undefined ? undefined : row.draft),
    ...(menuItems === undefined ? {} : { menuItems }),
    nameOf: (row) => row.name,
    nameColumn: "name",
    showDetails: (row) => {
      onOpen(row.stream);
    },
    keyOf: streamKeyOf,
    columnsFor: (fields, lists, order, records) => [
      ...streamColumns(day, records, planned),
      ...readOnlyAdded<StreamRow>({ ...added, fields, lists, order }),
    ],
    liveRecords: (rows) => liveRows(rows, streams, day),
    // The rows as everyone else sees them, made again from their schedules, since the live rows are
    // worked out from the schedule and would miss the published draft under a private change. Each
    // is made from the schedule with every draft, not the row's own, which the Draft view applies.
    sharedRecords: (rows) =>
      streamRows(
        streams
          .filter(({ id }) => rows.some((row) => row.id === id))
          .map(streamAsShared),
        show,
        day,
      ),
    // A schedule's retirement, which no column shows, is worded as a list's is.
    draftFields: (row, draft) => [
      ...(row.stream.draft === undefined
        ? []
        : configDraftFields(row.stream.draft, row.stream).filter(
            ({ key }) => key === "retired",
          )),
      ...draftFieldsOf(describedColumns(row), row, draft),
    ],
    drafts,
    decidable: (row) => drafts([row.id]).records.length > 0,
  };
}

// Whether a stream shows while retired streams are hidden: it is retired only once its retirement is
// approved.
export const shownUnlessRetired = (stream: ReleaseStream) =>
  !retiredLive(stream);
